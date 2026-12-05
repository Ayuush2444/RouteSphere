import {test,expect,type APIRequestContext} from "@playwright/test";
import {readFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
const demo=readFileSync(".env","utf8").match(/^DEMO_PASSWORD=(.+)$/m)?.[1].trim();
async function login(request:APIRequestContext,email:string){
 const result=await request.post("/api/v1/auth/login",{data:{email,password:demo}});
 expect(result.status()).toBe(200);
 return {authorization:"Bearer "+(await result.json()).data.access};
}
test("shipment moves from warehouse preparation to customer delivery proof",async({request})=>{
 const dispatch=await login(request,"dispatcher1@demo.invalid");
 const warehouse=await login(request,"warehouse1@demo.invalid");
 const customer=await login(request,"customer1@demo.invalid");
 const choices=await request.get("/api/v1/drivers",{headers:dispatch});
 const driver=(await choices.json()).data.find((row:{assigned:boolean})=>!row.assigned);
 const vehicleResult=await request.get("/api/v1/vehicles",{headers:dispatch});
 const vehicle=(await vehicleResult.json()).data.find((row:{assigned:boolean;status:string})=>!row.assigned&&row.status==="available");
 const allCustomers=await request.get("/api/v1/customers",{headers:dispatch});
 const client=(await allCustomers.json()).data[0];
 const name=Number(String(driver.name).split(" ").at(-1));
 const operator=await login(request,"driver"+name+"@demo.invalid");
 const created=await request.post("/api/v1/shipments",{headers:dispatch,data:{
  customer_id:client.id,warehouse_id:1,sender:"RouteSphere workflow test",receiver:"Demo receiver",
  pickup:"Harbor Hub",destination:"Mission District",weight_kg:12,volume_m3:1,priority:"standard",
  due_at:new Date(Date.now()+3600000).toISOString(),item:"Demo proof test parcel",quantity:1
 }});
 expect(created.status()).toBe(201);
 const {id}=(await created.json()).data;
 const path="/api/v1/shipments/"+id;
 const post=async(suffix:string,headers:Record<string,string>,data:object,status:number)=>{
  const response=await request.post(path+suffix,{headers,data});
  expect(response.status(),await response.text()).toBe(status);
  return response;
 };
 await post("/warehouse",warehouse,{action:"receive"},204);
 await post("/warehouse",warehouse,{action:"receive"},204);
 const stock=await request.get("/api/v1/warehouse/inventory",{headers:warehouse});
 expect((await stock.json()).data.some((row:{shipment_id:number})=>row.shipment_id===id)).toBe(true);
 await post("/warehouse",warehouse,{action:"scan",barcode:"DEMO-TEST-PARCEL"},204);
 await post("/warehouse",warehouse,{action:"prepare"},204);
 const assignment={driver_id:driver.user_id,vehicle_id:vehicle.id};
 const assignmentHeaders={...dispatch,"idempotency-key":randomUUID()};
 const first=await post("/assignment",assignmentHeaders,assignment,201);
 const second=await post("/assignment",assignmentHeaders,assignment,201);
 expect((await first.json()).data.id).toBe((await second.json()).data.id);
 await post("/warehouse",warehouse,{action:"load"},204);
 await post("/status",operator,{status:"in_transit"},200);
 await post("/stops/delivery",operator,{},409);
 await post("/stops/pickup",operator,{},204);
 await post("/stops/delivery",operator,{},204);
 await post("/proof",operator,{recipient:"Demo receiver",mime:"text/plain",base64:Buffer.from("Synthetic proof of delivery").toString("base64")},204);
 const final=await request.get(path,{headers:customer});
 expect((await final.json()).data.status).toBe("delivered");
 const proof=await request.get(path+"/proof",{headers:customer});
 expect(await proof.text()).toBe("Synthetic proof of delivery");
});
