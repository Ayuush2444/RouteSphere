import {readFileSync,writeFileSync} from "node:fs";
const schemas={"auth/login":{"email":"email","password":"password"},"auth/register":{"name":"string","email":"email","password":"password"},"auth/reset/request":{"email":"email"},"auth/reset/confirm":{"token":"string","password":"password"},"auth/profile":{"name":"string"},"auth/users/{id}":{"role":"dispatcher|driver|warehouse|customer|admin","active":"boolean","warehouse_id?":"integer"},"shipments":{"customer_id":"integer","warehouse_id":"integer","sender":"string","receiver":"string","pickup":"string","destination":"string","weight_kg":"number","volume_m3":"number","priority":"standard|urgent","due_at":"date-time","item":"string","quantity":"integer"},"shipments/{id}":{"priority?":"standard|urgent","due_at?":"date-time"},"shipments/{id}/assignment":{"driver_id":"integer","vehicle_id":"integer","route_id?":"integer"},"shipments/{id}/status":{"status":"ready|in_transit|delayed|failed","note?":"string"},"shipments/{id}/warehouse":{"action":"receive|scan|prepare|load|unload|handover","barcode?":"string"},"shipments/{id}/gps":{"event_id":"uuid","lat":"number","lon":"number","occurred_at":"date-time"},"shipments/{id}/proof":{"recipient":"string","mime":"image/png|image/jpeg|application/pdf|text/plain","base64":"string"},"vehicles":{"plate":"string","type":"string","capacity_kg":"integer","status?":"available|maintenance|retired"},"vehicles/{id}":{"plate":"string","type":"string","capacity_kg":"integer","status?":"available|maintenance|retired"},"drivers/{id}":{"license_ref":"string"},"maintenance":{"vehicle_id":"integer","description":"string","due_at":"date-time"},"routes":{"name":"string","input":"object"},"routes/optimize":{"depot":"object","capacity":"number","speed?":"number","stops":"array"},"geocode":{"address":"string"},"webhooks/shipping":{"event_id":"string","event_type":"label.created|label.voided"}};
const examples={"auth/login":{"email":"dispatcher1@demo.invalid","password":"{{demoPassword}}"},"shipments/{id}/assignment":{"driver_id":9,"vehicle_id":6,"route_id":1},"shipments/{id}/status":{"status":"in_transit"},"shipments/{id}/warehouse":{"action":"scan","barcode":"DEMO-001"},"geocode":{"address":"Harbor Hub"}};
const specPath="docs/openapi.json";
const postmanPath="docs/RouteSphere.postman_collection.json";
const read=path=>JSON.parse(readFileSync(path,"utf8"));
const write=(path,object)=>writeFileSync(path,JSON.stringify(object,null,2)+"\n");
const spec=read(specPath), collection=read(postmanPath);
for(const [path,ops] of Object.entries(spec.paths)){
 const key=path.slice(1);
 for(const [verb,op] of Object.entries(ops)){
  const data=schemas[key];
  if(data&&["post","patch"].includes(verb)){
   const fields=Object.entries(data);
   const properties=Object.fromEntries(fields.map(([name,format])=>{
    let schema;
    if(format.includes("|")) schema={type:"string",enum:format.split("|")};
    else if(["email","date-time","uuid","password"].includes(format)) schema={type:"string",format};
    else schema={type:format,...(format==="array"?{items:{type:"object"}}:{})};
    return [name.replace(/\?$/,""),schema];
   }));
   op.requestBody={required:true,content:{"application/json":{schema:{type:"object",properties,required:fields.filter(([name])=>!name.endsWith("?")).map(([name])=>name)},...(examples[key]?{example:examples[key]}:{})}}};
  }
  if(key==="shipments"&&verb==="get"){
   op.parameters=["page","limit","search","status","sort"].map(name=>({name,in:"query",schema:{type:["page","limit"].includes(name)?"integer":"string"}}));
  }
  if(key.endsWith("/assignment"))op.parameters.push({name:"Idempotency-Key",in:"header",required:true,schema:{type:"string",minLength:8,maxLength:128}});
  if(key==="webhooks/shipping")for(const name of ["X-Webhook-Timestamp","X-Webhook-Signature"])op.parameters.push({name,in:"header",required:true,schema:{type:"string"}});
  for(const [status,description] of Object.entries({201:"Created",202:"Accepted",204:"No content",429:"Rate limited"}))op.responses[status]={description};
  if(examples[key]&&verb==="post"){
   const item=collection.item.find(item=>item.name===op.summary);
   item.request.body={mode:"raw",raw:JSON.stringify(examples[key],null,2),options:{raw:{language:"json"}}};
   (item.request.header??=[]).push({key:"Content-Type",value:"application/json"});
   if(key.endsWith("/assignment"))item.request.header.push({key:"Idempotency-Key",value:"{{$guid}}"});
  }
 }
}
if(!collection.variable.some(item=>item.key==="demoPassword"))collection.variable.push({key:"demoPassword",value:""});
write(specPath,spec);write(postmanPath,collection);

