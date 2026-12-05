import {transaction,db} from "./db.js";
import {hashPassword} from "./security.js";
const password=process.env.DEMO_PASSWORD;
if (!password || password.length<12) throw new Error("Set a local DEMO_PASSWORD of at least 12 characters");
const passwordHash=hashPassword(password);
try{
 await transaction(async c=>{
  await c.query("SELECT pg_advisory_xact_lock(4311)");
  if((await c.query("SELECT 1 FROM users WHERE email='dispatcher1@demo.invalid'")).rowCount) return;
  await c.query("INSERT INTO warehouses(name,address) VALUES ('Harbor Hub','10 Harbor Lane'),('North Depot','25 Summit Street'),('East Terminal','45 Beacon Avenue')");
  for(const [role,count] of Object.entries({dispatcher:3,driver:10,warehouse:5,customer:10,admin:1})){
   for(let n=1;n<=count;n++){
    const name=role==="admin"?"Fleet Administrator":role[0].toUpperCase()+role.slice(1)+" "+n;
    const {rows:[user]}=await c.query("INSERT INTO users(email,name,password_hash,role,warehouse_id) VALUES($1,$2,$3,$4,$5) RETURNING id",[`${role}${n}@demo.invalid`,name,passwordHash,role,role==="warehouse"?(n-1)%3+1:null]);
    if(role==="driver") await c.query("INSERT INTO drivers VALUES($1,$2)",[user.id,"DEMO-"+n]);
   }
  }
  await c.query("INSERT INTO vehicles(plate,type,capacity_kg,status) SELECT 'RS-'||lpad(n::text,3,'0'),CASE WHEN n%2=0 THEN 'Truck' ELSE 'Van' END,1000+n*50,CASE WHEN n>17 THEN 'maintenance' ELSE 'available' END FROM generate_series(1,20)n");
  await c.query("INSERT INTO routes(name) SELECT 'Metro route '||n FROM generate_series(1,15)n");
  await c.query("INSERT INTO maintenance(vehicle_id,description,due_at) SELECT id,'Scheduled inspection',now()+id*interval '1 day' FROM vehicles");
  const {rows:customers}=await c.query("SELECT id FROM users WHERE role='customer' ORDER BY id");
  const {rows:drivers}=await c.query("SELECT user_id FROM drivers ORDER BY user_id");
  const statuses=["in_transit","delayed","assigned","in_transit","delayed","pending","ready","delivered","failed","pending"];
  for(let i=0;i<50;i++){
    const status=i<5?statuses[i]:statuses[5+i%5];
    const customer=customers[i%10].id;
    const {rows:[item]}=await c.query(`INSERT INTO shipments(tracking,customer_id,warehouse_id,sender,receiver,pickup,destination,weight_kg,volume_m3,priority,due_at,status)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,now()+$11*interval '1 hour',$12) RETURNING id`,
      ["RS-"+String(1001+i),customer,i%3+1,["Meridian Goods","Atlas Supply","Beacon Commerce","Northstar Studio"][i%4],"Demo recipient "+(i+1),["Harbor Hub","North Depot","East Terminal"][i%3],["SoMa","Mission District","North Beach","Sunset District","Potrero Hill"][i%5]+" · San Francisco",12+i,0.8,i%6===0?"urgent":"standard",status==="delayed"?-2:10+i,status]);
    await c.query("INSERT INTO shipment_stops(shipment_id,kind,lat,lon) VALUES ($1,'pickup',37.76,-122.44),($1,'delivery',$2,$3)",[item.id,37.74+i%9*.007,-122.49+i%13*.007]);
    await c.query("INSERT INTO shipment_items(shipment_id,description,quantity) VALUES($1,'Demo cartons',$2)",[item.id,1+i%4]);
    await c.query("INSERT INTO status_history(shipment_id,status) VALUES($1,'pending'),($1,$2)",[item.id,status]);
    if(i<5) await c.query("INSERT INTO assignments(shipment_id,vehicle_id,driver_id,route_id,request_key,started_at) VALUES($1,$2,$3,$2,$4,CASE WHEN $5 THEN now() END)",[item.id,i+1,drivers[i].user_id,"seed-"+i,status!=="assigned"]);
    if(status==="delivered") await c.query("INSERT INTO proofs(shipment_id,recipient,mime,content) VALUES($1,$2,'text/plain',convert_to('Synthetic signed receipt','UTF8'))",[item.id,"Demo recipient "+(i+1)]);
    if(i<10) await c.query("INSERT INTO notifications(user_id,message) VALUES($1,$2)",[customer,"Shipment RS-"+(1001+i)+" is "+status.replace("_"," ")]);
  }
  await c.query(`INSERT INTO gps_events(event_id,vehicle_id,shipment_id,lat,lon,occurred_at)
   SELECT md5('routesphere-seed-'||n)::uuid,(n-1)%20+1,a.shipment_id,37.74+(n%23)*.002,-122.49+(n%27)*.003,now()-(501-n)*interval '30 seconds'
   FROM generate_series(1,500)n LEFT JOIN assignments a ON a.vehicle_id=(n-1)%20+1`);
  await c.query("INSERT INTO latest_positions SELECT DISTINCT ON(vehicle_id) vehicle_id,event_id,occurred_at FROM gps_events ORDER BY vehicle_id,occurred_at DESC,event_id DESC");
  console.log("Synthetic dataset seeded");
 });
} finally {await db.end();}

