import {Queue,Worker} from "bullmq";
import {db,transaction} from "./db.js";
import {recordStatus} from "./domain.js";
import {randomUUID} from "node:crypto";
const connection={host:process.env.REDIS_HOST||"127.0.0.1",port:Number(process.env.REDIS_PORT||6379)};
const name="routesphere-notifications";
const queue=new Queue(name,{connection});
const log=(event:string,details:object={})=>console.log(JSON.stringify({event,...details}));
const worker=new Worker(name,async job=>{
 const id=Number(job.data.id);
 const {rows:[item]}=await db.query("SELECT delivery_state FROM notifications WHERE id=$1",[id]);
 if(item?.delivery_state!=="pending") return;
 if(process.env.MOCK_NOTIFICATION_MODE==="outage"){
  await db.query("UPDATE notifications SET attempts=$2,delivery_state=CASE WHEN $2>=3 THEN 'failed' ELSE 'pending' END WHERE id=$1 AND delivery_state='pending'",[id,job.attemptsMade+1]);
  throw new Error("mock_notification_unavailable");
 }
 await db.query("UPDATE notifications SET delivery_state='delivered',attempts=$2 WHERE id=$1 AND delivery_state='pending'",[id,job.attemptsMade+1]);
 log("mock_notification_delivered",{notificationId:id});
},{connection});
worker.on("error",()=>log("queue_connection_error"));
worker.on("failed",(job)=>log("notification_attempt_failed",{id:job?.id,attempt:job?.attemptsMade}));
queue.on("error",()=>log("queue_connection_error"));
async function tick(){
 await transaction(async c=>{
  const {rows}=await c.query("SELECT * FROM shipments WHERE status='in_transit' AND due_at<now() LIMIT 50 FOR UPDATE SKIP LOCKED");
  for(const row of rows) await recordStatus(c,row,"delayed",null,randomUUID(),"Delivery window elapsed");
 });
 const {rows}=await db.query("SELECT id FROM notifications WHERE delivery_state='pending' ORDER BY id LIMIT 100");
 for(const {id} of rows) await queue.add("deliver",{id},{jobId:"notification-"+id,attempts:3,backoff:{type:"exponential",delay:1000},removeOnComplete:true,removeOnFail:true});
}
let stop=false;
let wait:ReturnType<typeof setTimeout>|undefined;
let running:Promise<void>|undefined;
function run(){
 running=tick().catch(()=>log("worker_poll_failed")).finally(()=>{if(!stop)wait=setTimeout(run,2500);});
}
run();
async function shutdown(){
 stop=true;
 clearTimeout(wait);
 await worker.close();
 await queue.close();
 await running;
 await db.end();
}
process.once("SIGTERM",()=>void shutdown());
process.once("SIGINT",()=>void shutdown());
