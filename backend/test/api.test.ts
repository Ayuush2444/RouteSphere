import {after,test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import {app} from "../src/app.js";
import {db} from "../src/db.js";
import {checkTransition} from "../src/domain.js";
const api=request(app);
const v="/api/v1";
const live=Boolean(process.env.DATABASE_URL&&process.env.DEMO_PASSWORD);
after(()=>db.end());
test("health and request ID",async()=>{
 const r=await api.get("/api/health").expect(200);
 assert.ok(r.headers["x-request-id"]);
});
test("invalid and missing authentication",async()=>{
 await api.get(v+"/shipments").expect(401);
 await api.get(v+"/shipments").set("authorization","Bearer invalid").expect(401);
});
test("invalid login returns a safe response",async()=>{
 const result=await api.post(v+"/auth/login").send({email:"bad",password:"secret"}).expect(422);
 assert.equal(result.body.error.code,"validation_error");
 assert.ok(!JSON.stringify(result.body).includes("secret"));
});
test("webhook signature is mandatory",async()=>{
 await api.post(v+"/webhooks/shipping").send({event_id:"example"}).expect(401);
});
test("valid and invalid shipment transitions",()=>{
 assert.doesNotThrow(()=>checkTransition("assigned","in_transit"));
 assert.throws(()=>checkTransition("pending","delivered"));
});
async function signIn(role:string,number=1){
 const response=await api.post(v+"/auth/login").send({email:role+number+"@demo.invalid",password:process.env.DEMO_PASSWORD}).expect(200);
 return {token:"Bearer "+response.body.data.access,cookie:response.headers["set-cookie"][0].split(";")[0]};
}
test("cross-customer and cross-driver boundaries", {skip:!live},async()=>{
 const customer=await signIn("customer");
 const driver=await signIn("driver");
 await api.get(v+"/shipments/1").set("authorization",customer.token).expect(200);
 await api.get(v+"/shipments/2").set("authorization",customer.token).expect(404);
 await api.get(v+"/shipments/1").set("authorization",driver.token).expect(200);
 await api.get(v+"/shipments/2").set("authorization",driver.token).expect(404);
 await api.get(v+"/fleet/positions").set("authorization",customer.token).expect(403);
 await api.patch(v+"/auth/users/1").set("authorization",customer.token).send({active:true,role:"admin"}).expect(403);
});
test("refresh rotation, replay revocation and expired JWT",{skip:!live},async()=>{
 const dispatcher=await signIn("dispatcher");
 const second=await api.post(v+"/auth/refresh").set("cookie",dispatcher.cookie).expect(200);
 const next=second.headers["set-cookie"][0].split(";")[0];
 await api.post(v+"/auth/refresh").set("cookie",dispatcher.cookie).expect(401);
 await api.post(v+"/auth/refresh").set("cookie",next).expect(401);
 const expired=jwt.sign({sub:"1",sid:randomUUID()},process.env.JWT_SECRET!,{issuer:"routesphere",audience:"routesphere-web",expiresIn:-5});
 await api.get(v+"/shipments").set("authorization","Bearer "+expired).expect(401);
});
for(const resource of ["vehicle","driver"]){
 test("concurrent assignment protects "+resource,{skip:!live},async()=>{
  const {token}=await signIn("dispatcher");
  const marker=randomUUID();
  const {rows}=await db.query(`INSERT INTO shipments(tracking,customer_id,warehouse_id,sender,receiver,pickup,destination,weight_kg,volume_m3,priority,due_at,status)
  SELECT $1||n, (SELECT min(id) FROM users WHERE role='customer'),1,'Mock sender','Mock recipient','A','B',10,1,'standard',now()+interval '1 hour','ready'
  FROM generate_series(1,2)n RETURNING id`,[marker]);
  const {rows:drivers}=await db.query("SELECT user_id FROM drivers ORDER BY user_id OFFSET 5 LIMIT 2");
  const start=(i:number)=>api.post(v+"/shipments/"+rows[i].id+"/assignment").set("authorization",token).set("idempotency-key",randomUUID()).send({
   driver_id:drivers[resource==="driver"?0:i].user_id,vehicle_id:resource==="vehicle"?6:6+i
  });
  try{
   const statuses=(await Promise.all([start(0),start(1)])).map(response=>response.status).sort();
   assert.deepEqual(statuses,[201,409]);
  }finally{
   const ids=rows.map(row=>row.id);
   await db.query("DELETE FROM assignments WHERE shipment_id=ANY($1::int[])",[ids]);
   await db.query("DELETE FROM status_history WHERE shipment_id=ANY($1::int[])",[ids]);
   await db.query("DELETE FROM audit_log WHERE entity_id=ANY($1::text[]) AND action='shipment.assigned'",[ids.map(String)]);
   await db.query("DELETE FROM notifications WHERE message LIKE $1",[marker+"%"]);
   await db.query("DELETE FROM shipments WHERE id=ANY($1::int[])",[ids]);
  }
 });
}
