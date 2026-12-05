import {Router,type Request} from "express";
import type {PoolClient} from "pg";
import {randomUUID} from "node:crypto";
import {z} from "zod";
import {db,transaction} from "./db.js";
import {id,text,date,page,permit,ok,missing,conflict,Fault} from "./http.js";
import {statuses,scope,recordStatus} from "./domain.js";
import {geocode,tracking,mockLabel} from "./providers.js";
export const shipments=Router();
type Query=Pick<PoolClient,"query">;
const shipmentInput=z.object({customer_id:id,warehouse_id:id,sender:text,receiver:text,pickup:text,destination:text,weight_kg:z.coerce.number().positive().max(999999),volume_m3:z.coerce.number().positive().max(9999),priority:z.enum(["standard","urgent"]),due_at:date,item:text,quantity:z.coerce.number().int().min(1).max(10000)});
async function getShipment(req:Request,c:Query=db,lock=false){
 const shipmentId=id.parse(req.params.id);
 const lookup=scope(req.user,2);
 const {rows:[row]}=await c.query("SELECT s.* FROM shipments s WHERE s.id=$1 AND "+lookup.sql+(lock?" FOR UPDATE OF s":""),lookup.value===undefined?[shipmentId]:[shipmentId,lookup.value]);
 if(!row) throw missing();
 return row;
}
shipments.get("/",async(req,res)=>{
 const filters=page.extend({status:z.enum(statuses).optional()}).parse(req.query);
 const values:unknown[]=[filters.limit,(filters.page-1)*filters.limit,filters.search,filters.status??null];
 const lookup=scope(req.user,5);
 if(lookup.value!==undefined) values.push(lookup.value);
 const where=" WHERE "+lookup.sql+" AND ($3='' OR s.tracking ILIKE '%'||$3||'%' OR s.destination ILIKE '%'||$3||'%') AND ($4::text IS NULL OR s.status=$4)";
 const orders={newest:"s.id DESC",oldest:"s.id",due:"s.due_at,s.id"};
 const [{rows},{rows:[count]}]=await Promise.all([
  db.query("SELECT s.* FROM shipments s"+where+" ORDER BY "+orders[filters.sort]+" LIMIT $1 OFFSET $2",values),
  db.query("SELECT count(*)::int AS total FROM shipments s"+where.replaceAll("$3","$1").replaceAll("$4","$2").replaceAll("$5","$3"),values.slice(2))
 ]);
 ok(res,{items:rows,total:count.total,page:filters.page,limit:filters.limit});
});
shipments.get("/summary",async(req,res)=>{
 const lookup=scope(req.user,1);
 const {rows}=await db.query("SELECT status,count(*)::int AS count FROM shipments s WHERE "+lookup.sql+" GROUP BY status",lookup.value===undefined?[]:[lookup.value]);
 ok(res,rows);
});
shipments.post("/",permit("dispatcher"),async(req,res)=>{
 const data=shipmentInput.parse(req.body);
 const result=await transaction(async c=>{
  if(!(await c.query("SELECT 1 FROM users WHERE id=$1 AND role='customer' AND active",[data.customer_id])).rowCount) throw missing();
  const {rows:[row]}=await c.query(`INSERT INTO shipments(tracking,customer_id,warehouse_id,sender,receiver,pickup,destination,weight_kg,volume_m3,priority,due_at)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,["RS-"+randomUUID().slice(0,12).toUpperCase(),data.customer_id,data.warehouse_id,data.sender,data.receiver,data.pickup,data.destination,data.weight_kg,data.volume_m3,data.priority,data.due_at]);
  for(const [kind,address] of [["pickup",data.pickup],["delivery",data.destination]]){
   const coordinates=geocode(address);
   await c.query("INSERT INTO shipment_stops(shipment_id,kind,lat,lon) VALUES($1,$2,$3,$4)",[row.id,kind,coordinates.lat,coordinates.lon]);
  }
  await c.query("INSERT INTO shipment_items(shipment_id,description,quantity) VALUES($1,$2,$3)",[row.id,data.item,data.quantity]);
  await c.query("INSERT INTO status_history(shipment_id,status,actor_id) VALUES($1,'pending',$2)",[row.id,req.user.id]);
  return row;
 });
 ok(res,result,201);
});
shipments.get("/:id",async(req,res)=>{
 const row=await getShipment(req);
 const results=await Promise.all([
  db.query("SELECT status,note,created_at FROM status_history WHERE shipment_id=$1 ORDER BY id",[row.id]),
  db.query("SELECT kind,lat,lon,completed_at FROM shipment_stops WHERE shipment_id=$1 ORDER BY id",[row.id]),
  db.query("SELECT description,quantity FROM shipment_items WHERE shipment_id=$1",[row.id]),
  db.query("SELECT recipient,mime,created_at FROM proofs WHERE shipment_id=$1",[row.id]),
  req.user.role==="customer"?Promise.resolve({rows:[]}):db.query("SELECT a.vehicle_id,a.driver_id,a.route_id,a.started_at,r.name AS route_name,r.plan FROM assignments a LEFT JOIN routes r ON r.id=a.route_id WHERE shipment_id=$1 ORDER BY a.id DESC LIMIT 1",[row.id]),
  req.user.role==="warehouse"?db.query("SELECT action,barcode,created_at FROM warehouse_activity WHERE shipment_id=$1 ORDER BY id",[row.id]):Promise.resolve({rows:[]})
 ]);
 ok(res,{...row,history:results[0].rows,stops:results[1].rows,items:results[2].rows,proof:results[3].rows[0],assignment:results[4].rows[0],activity:results[5].rows});
});
shipments.patch("/:id",permit("dispatcher"),async(req,res)=>{
 const data=shipmentInput.pick({due_at:true,priority:true}).partial().refine(d=>Object.keys(d).length>0).parse(req.body);
 ok(res,await transaction(async c=>{
  const row=await getShipment(req,c,true);
  if(!["pending","ready"].includes(row.status)) throw conflict("Only pending or ready shipments can be edited");
  return (await c.query("UPDATE shipments SET due_at=COALESCE($2,due_at),priority=COALESCE($3,priority) WHERE id=$1 RETURNING *",[row.id,data.due_at,data.priority])).rows[0];
 }));
});
shipments.delete("/:id",permit("dispatcher"),async(req,res)=>{
 await transaction(async c=>recordStatus(c,await getShipment(req,c,true),"cancelled",req.user.id,req.requestId));
 res.sendStatus(204);
});
shipments.post("/:id/assignment",permit("dispatcher"),async(req,res)=>{
 const data=z.object({driver_id:id,vehicle_id:id,route_id:id.optional()}).parse(req.body);
 const key=z.string().trim().min(8).max(128).parse(req.get("idempotency-key"));
 const result=await transaction(async c=>{
  await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",[key]);
  const row=await getShipment(req,c,true);
  const {rows:[existing]}=await c.query("SELECT * FROM assignments WHERE request_key=$1",[key]);
  if(existing){
   if(existing.shipment_id!==row.id||existing.driver_id!==data.driver_id||existing.vehicle_id!==data.vehicle_id||existing.route_id!==(data.route_id??null)) throw conflict("Idempotency key is already in use");
   return existing;
  }
  if(row.status!=="ready") throw conflict("Prepare the shipment first");
  const {rows:[vehicle]}=await c.query("SELECT capacity_kg,status FROM vehicles WHERE id=$1 FOR UPDATE",[data.vehicle_id]);
  const driver=await c.query("SELECT 1 FROM users JOIN drivers ON user_id=users.id WHERE user_id=$1 AND active AND role='driver' FOR UPDATE OF users",[data.driver_id]);
  if(!vehicle||!driver.rowCount) throw missing();
  if(vehicle.status!=="available"||Number(row.weight_kg)>vehicle.capacity_kg) throw conflict("Vehicle is unavailable or exceeds capacity");
  const {rows:[assignment]}=await c.query("INSERT INTO assignments(shipment_id,vehicle_id,driver_id,route_id,request_key) VALUES($1,$2,$3,$4,$5) RETURNING *",[row.id,data.vehicle_id,data.driver_id,data.route_id??null,key]);
  await recordStatus(c,row,"assigned",req.user.id,req.requestId);
  await c.query("INSERT INTO notifications(user_id,message) VALUES($1,$2)",[data.driver_id,"New dispatch: "+row.tracking]);
  return assignment;
 });
 ok(res,result,201);
});
shipments.post("/:id/status",permit("driver","dispatcher"),async(req,res)=>{
 const data=z.object({status:z.enum(["ready","in_transit","delayed","failed"]),note:text.optional()}).parse(req.body);
 if(req.user.role==="driver"&&data.status==="ready") throw new Fault(403,"forbidden","Warehouse preparation required");
 await transaction(async c=>recordStatus(c,await getShipment(req,c,true),data.status,req.user.id,req.requestId,data.note));
 ok(res,{status:data.status});
});
shipments.post("/:id/stops/:kind",permit("driver"),async(req,res)=>{
 const kind=z.enum(["pickup","delivery"]).parse(req.params.kind);
 await transaction(async c=>{
  const row=await getShipment(req,c,true);
  if(!["in_transit","delayed"].includes(row.status)) throw conflict("Start the trip before completing a stop");
  if(kind==="delivery"&&!(await c.query("SELECT 1 FROM shipment_stops WHERE shipment_id=$1 AND kind='pickup' AND completed_at IS NOT NULL",[row.id])).rowCount) throw conflict("Complete pickup first");
  await c.query("UPDATE shipment_stops SET completed_at=COALESCE(completed_at,now()) WHERE shipment_id=$1 AND kind=$2",[row.id,kind]);
 });
 res.sendStatus(204);
});
shipments.post("/:id/warehouse",permit("warehouse"),async(req,res)=>{
 const data=z.object({action:z.enum(["receive","scan","prepare","load","unload","handover"]),barcode:text.optional()}).parse(req.body);
 if(data.action==="scan"&&!data.barcode) throw new Fault(422,"barcode_required","Enter a package barcode");
 await transaction(async c=>{
  const row=await getShipment(req,c,true);
  if(data.action==="prepare") await recordStatus(c,row,"ready",req.user.id,req.requestId);
  if(["receive","load","unload","handover"].includes(data.action)){
   const ledger=await c.query("SELECT kind,delta FROM warehouse_movements WHERE shipment_id=$1",[row.id]);
   if(ledger.rows.some(entry=>entry.kind===data.action)) return;
   const balance=ledger.rows.reduce((sum,entry)=>sum+entry.delta,0);
   const inbound=["receive","unload"].includes(data.action);
   if(inbound&&balance!==0) throw conflict("Shipment is already in warehouse inventory");
   if(!inbound&&balance!==1) throw conflict("Receive or unload the shipment before releasing it");
   if(data.action==="load"&&!["ready","assigned","in_transit"].includes(row.status)) throw conflict("Prepare the shipment before loading it");
   await c.query("INSERT INTO warehouse_movements(shipment_id,warehouse_id,actor_id,kind,delta) VALUES($1,$2,$3,$4,$5)",[row.id,row.warehouse_id,req.user.id,data.action,inbound?1:-1]);
  }
  await c.query("INSERT INTO warehouse_activity(shipment_id,actor_id,action,barcode) VALUES($1,$2,$3,$4)",[row.id,req.user.id,data.action,data.barcode??null]);
 });
 res.sendStatus(204);
});
shipments.post("/:id/proof",permit("driver"),async(req,res)=>{
 const data=z.object({recipient:text,mime:z.enum(["image/png","image/jpeg","application/pdf","text/plain"]),base64:z.string().min(4).max(2796204).regex(/^[A-Za-z0-9+/]+={0,2}$/)}).parse(req.body);
 const bytes=Buffer.from(data.base64,"base64");
 if(!bytes.length||bytes.length>2097152||bytes.toString("base64")!==data.base64) throw new Fault(422,"proof_invalid","Upload a file up to 2 MB");
 await transaction(async c=>{
  const row=await getShipment(req,c,true);
  if(!(await c.query("SELECT 1 FROM shipment_stops WHERE shipment_id=$1 AND kind='delivery' AND completed_at IS NOT NULL",[row.id])).rowCount) throw conflict("Complete the delivery stop first");
  await recordStatus(c,row,"delivered",req.user.id,req.requestId);
  await c.query("INSERT INTO proofs(shipment_id,recipient,mime,content) VALUES($1,$2,$3,$4)",[row.id,data.recipient,data.mime,bytes]);
 });
 res.sendStatus(204);
});
shipments.get("/:id/proof",async(req,res)=>{
 const row=await getShipment(req);
 const {rows:[proof]}=await db.query("SELECT mime,content FROM proofs WHERE shipment_id=$1",[row.id]);
 if(!proof) throw missing();
 res.set("Content-Disposition",'attachment; filename="delivery-proof"').type(proof.mime).send(proof.content);
});
shipments.get("/:id/label",permit("dispatcher","warehouse"),async(req,res)=>{
 const row=await getShipment(req);
 ok(res,mockLabel(row.tracking,row.destination));
});
shipments.get("/:id/tracking",async(req,res)=>{
 const row=await getShipment(req);
 const path=req.user.role==="dispatcher"||req.user.role==="admin"?"/history":"/latest";
 ok(res,await tracking("/shipments/"+row.id+path,req.requestId));
});
shipments.get("/:id/eta",async(req,res)=>{
 const row=await getShipment(req);
 ok(res,await tracking("/shipments/"+row.id+"/eta",req.requestId));
});
shipments.post("/:id/gps",permit("driver","dispatcher"),async(req,res)=>{
 const row=await getShipment(req);
 if(!["in_transit","delayed"].includes(row.status)) throw conflict("Shipment is outside an active trip");
 const {rows:[a]}=await db.query("SELECT vehicle_id FROM assignments WHERE shipment_id=$1 AND ended_at IS NULL",[row.id]);
 if(!a) throw missing();
 const data=z.object({lat:z.number().min(-90).max(90),lon:z.number().min(-180).max(180),occurred_at:date,event_id:z.uuid()}).parse(req.body);
 ok(res,await tracking("/gps",req.requestId,{...data,vehicle_id:a.vehicle_id,shipment_id:row.id}),202);
});
