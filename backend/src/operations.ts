import {Router} from "express";
import {z} from "zod";
import {db,transaction} from "./db.js";
import {permit,ok,id,text,date,missing,conflict} from "./http.js";
import {tracking,geocode} from "./providers.js";
export const operations=Router();
const vehicle=z.object({plate:text,type:text,capacity_kg:z.coerce.number().int().min(1).max(100000),status:z.enum(["available","maintenance","retired"]).default("available")});
operations.get("/vehicles",permit("admin","dispatcher"),async(_req,res)=>{
 ok(res,(await db.query("SELECT v.*,EXISTS(SELECT 1 FROM assignments WHERE vehicle_id=v.id AND ended_at IS NULL) AS assigned FROM vehicles v ORDER BY v.id LIMIT 100")).rows);
});
operations.post("/vehicles",permit("admin"),async(req,res)=>{
 const d=vehicle.parse(req.body);
 ok(res,(await db.query("INSERT INTO vehicles(plate,type,capacity_kg,status) VALUES($1,$2,$3,$4) RETURNING *",[d.plate,d.type,d.capacity_kg,d.status])).rows[0],201);
});
operations.patch("/vehicles/:id",permit("admin"),async(req,res)=>{
 const d=vehicle.parse(req.body);
 ok(res,await transaction(async c=>{
  const key=id.parse(req.params.id);
  if(!(await c.query("SELECT 1 FROM vehicles WHERE id=$1 FOR UPDATE",[key])).rowCount) throw missing();
  if((await c.query("SELECT 1 FROM assignments WHERE vehicle_id=$1 AND ended_at IS NULL",[key])).rowCount) throw conflict("Vehicle is assigned to an active dispatch");
  return (await c.query("UPDATE vehicles SET plate=$1,type=$2,capacity_kg=$3,status=$4 WHERE id=$5 RETURNING *",[d.plate,d.type,d.capacity_kg,d.status,key])).rows[0];
 }));
});
operations.get("/drivers",permit("admin","dispatcher"),async(_req,res)=>{
 ok(res,(await db.query("SELECT d.user_id,u.name,d.license_ref,EXISTS(SELECT 1 FROM assignments WHERE driver_id=d.user_id AND ended_at IS NULL) AS assigned FROM drivers d JOIN users u ON u.id=d.user_id WHERE u.active AND u.role='driver' ORDER BY d.user_id LIMIT 100")).rows);
});
operations.patch("/drivers/:id",permit("admin"),async(req,res)=>{
 const {license_ref}=z.object({license_ref:text}).parse(req.body);
 const {rows:[row]}=await db.query("UPDATE drivers SET license_ref=$2 WHERE user_id=$1 RETURNING *",[id.parse(req.params.id),license_ref]);
 if(!row) throw missing();
 ok(res,row);
});
operations.get("/customers",permit("dispatcher"),async(_req,res)=>{ok(res,(await db.query("SELECT id,name FROM users WHERE role='customer' AND active ORDER BY id LIMIT 100")).rows);});
operations.get("/warehouses",permit("dispatcher","warehouse","admin"),async(req,res)=>{ok(res,(await db.query("SELECT * FROM warehouses WHERE $1::int IS NULL OR id=$1 ORDER BY id",[req.user.role==="warehouse"?req.user.warehouse_id??-1:null])).rows);});
operations.get("/warehouse/inventory",permit("warehouse"),async(req,res)=>{
 const {rows}=await db.query("SELECT shipment_id,tracking,status,package_count FROM warehouse_inventory WHERE warehouse_id=$1 ORDER BY tracking LIMIT 100",[req.user.warehouse_id]);
 ok(res,rows);
});
operations.get("/maintenance",permit("admin"),async(_req,res)=>{ok(res,(await db.query("SELECT m.*,v.plate FROM maintenance m JOIN vehicles v ON v.id=m.vehicle_id ORDER BY m.due_at LIMIT 100")).rows);});
operations.post("/maintenance",permit("admin"),async(req,res)=>{
 const d=z.object({vehicle_id:id,description:text,due_at:date}).parse(req.body);
 ok(res,(await db.query("INSERT INTO maintenance(vehicle_id,description,due_at) VALUES($1,$2,$3) RETURNING *",[d.vehicle_id,d.description,d.due_at])).rows[0],201);
});
operations.patch("/maintenance/:id",permit("admin"),async(req,res)=>{
 const {rows:[row]}=await db.query("UPDATE maintenance SET completed_at=COALESCE(completed_at,now()) WHERE id=$1 RETURNING *",[id.parse(req.params.id)]);
 if(!row) throw missing();
 ok(res,row);
});
operations.get("/routes",permit("dispatcher","admin","driver"),async(req,res)=>{
 ok(res,(await db.query("SELECT * FROM routes r WHERE $1::int IS NULL OR EXISTS(SELECT 1 FROM assignments a WHERE a.route_id=r.id AND a.driver_id=$1 AND a.ended_at IS NULL) ORDER BY r.id LIMIT 100",[req.user.role==="driver"?req.user.id:null])).rows);
});
operations.post("/routes/optimize",permit("dispatcher"),async(req,res)=>{ok(res,await tracking("/optimize",req.requestId,req.body));});
operations.post("/routes",permit("dispatcher"),async(req,res)=>{
 const {name,input}=z.object({name:text,input:z.record(z.string(),z.unknown())}).parse(req.body);
 const plan=await tracking("/optimize",req.requestId,input);
 ok(res,(await db.query("INSERT INTO routes(name,plan) VALUES($1,$2) RETURNING *",[name,plan])).rows[0],201);
});
operations.get("/fleet/positions",permit("dispatcher","admin"),async(req,res)=>{ok(res,await tracking("/fleet",req.requestId));});
operations.get("/analytics",permit("dispatcher","admin"),async(_req,res)=>{
 const {rows:[row]}=await db.query(`SELECT (SELECT count(*)::int FROM shipments) AS shipments,
 (SELECT count(*)::int FROM vehicles v WHERE status='available' AND NOT EXISTS(SELECT 1 FROM assignments WHERE vehicle_id=v.id AND ended_at IS NULL)) AS available_vehicles,
 (SELECT count(*)::int FROM users u WHERE role='driver' AND active AND NOT EXISTS(SELECT 1 FROM assignments WHERE driver_id=u.id AND ended_at IS NULL)) AS available_drivers,
 (SELECT count(*)::int FROM assignments WHERE ended_at IS NULL) AS active_assignments,
 (SELECT count(*)::int FROM maintenance WHERE completed_at IS NULL AND due_at<now()+interval '7 days') AS maintenance_due`);
 ok(res,row);
});
operations.get("/notifications",async(req,res)=>{ok(res,(await db.query("SELECT id,message,channel,delivery_state,read_at,created_at FROM notifications WHERE user_id=$1 ORDER BY id DESC LIMIT 100",[req.user.id])).rows);});
operations.patch("/notifications/:id",async(req,res)=>{
 if(!(await db.query("UPDATE notifications SET read_at=COALESCE(read_at,now()) WHERE id=$1 AND user_id=$2",[id.parse(req.params.id),req.user.id])).rowCount) throw missing();
 res.sendStatus(204);
});
operations.get("/jobs/failed",permit("admin"),async(_req,res)=>{ok(res,(await db.query("SELECT id,channel,delivery_state,attempts,created_at FROM notifications WHERE delivery_state='failed' ORDER BY id LIMIT 100")).rows);});
operations.post("/jobs/:id/retry",permit("admin"),async(req,res)=>{
 if(!(await db.query("UPDATE notifications SET delivery_state='pending',attempts=0 WHERE id=$1 AND delivery_state='failed'",[id.parse(req.params.id)])).rowCount) throw missing();
 res.sendStatus(204);
});
operations.post("/geocode",permit("dispatcher"),(req,res)=>{ok(res,geocode(z.object({address:text}).parse(req.body).address));});
