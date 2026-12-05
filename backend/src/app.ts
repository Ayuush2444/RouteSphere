import express,{type ErrorRequestHandler} from "express";
import helmet from "helmet";
import {rateLimit} from "express-rate-limit";
import {createHmac,randomUUID,timingSafeEqual} from "node:crypto";
import swagger from "swagger-ui-express";
import {readFileSync} from "node:fs";
import {z,ZodError} from "zod";
import {db} from "./db.js";
import {auth,authenticate} from "./auth.js";
import {shipments} from "./shipments.js";
import {operations} from "./operations.js";
import {Fault,ok} from "./http.js";
import {secret} from "./security.js";
export const app=express();
app.disable("x-powered-by");
app.use(helmet({strictTransportSecurity:process.env.SECURE_COOKIE==="1"?undefined:false}));
app.use((req,res,next)=>{
 req.requestId=randomUUID();
 res.set("x-request-id",req.requestId);
 const started=Date.now();
 res.on("finish",()=>console.log(JSON.stringify({requestId:req.requestId,method:req.method,route:req.route?.path||null,status:res.statusCode,ms:Date.now()-started})));
 next();
});
app.use(rateLimit({windowMs:60000,limit:240,handler:(_req,_res,next)=>next(new Fault(429,"rate_limited","Please try again shortly"))}));
app.get("/api/health",(_req,res)=>{ok(res,{status:"ok"});});
app.get("/api/ready",async(_req,res)=>{await db.query("SELECT 1 FROM migrations LIMIT 1");ok(res,{status:"ready"});});
const spec=JSON.parse(readFileSync(new URL("../../docs/openapi.json",import.meta.url),"utf8"));
app.get("/api/openapi.json",(_req,res)=>{res.json(spec);});
const swaggerPage=swagger.generateHTML(spec,{customSiteTitle:"RouteSphere API"})
 .replaceAll('="./','="/api/docs/').replaceAll("='./","='/api/docs/");
app.get("/api/docs",(_req,res)=>{res.type("html").send(swaggerPage);});
app.use("/api/docs",swagger.serveFiles(spec));
app.post("/api/v1/webhooks/shipping",express.raw({type:"application/json",limit:"32kb"}),async(req,res)=>{
 if(!Buffer.isBuffer(req.body)) throw new Fault(415,"unsupported_media","Use application/json");
 const timestamp=req.get("x-webhook-timestamp")||"";
 const signature=req.get("x-webhook-signature")||"";
 const expected=createHmac("sha256",secret("WEBHOOK_SECRET")).update(timestamp+".").update(req.body).digest("hex");
 if(!/^\d{10}$/.test(timestamp)||Math.abs(Date.now()/1000-Number(timestamp))>300||!/^\p{ASCII_Hex_Digit}{64}$/u.test(signature)||!timingSafeEqual(Buffer.from(signature,"hex"),Buffer.from(expected,"hex"))) throw new Fault(401,"bad_signature","Webhook signature could not be verified");
 let raw:unknown;
 try{raw=JSON.parse(req.body.toString("utf8"));}catch{throw new Fault(400,"bad_json","Malformed JSON");}
 const payload=z.object({event_id:z.string().min(1).max(120),event_type:z.enum(["label.created","label.voided"])}).parse(raw);
 const result=await db.query("INSERT INTO webhook_events(event_id,event_type) VALUES($1,$2) ON CONFLICT DO NOTHING",[payload.event_id,payload.event_type]);
 ok(res,{duplicate:!result.rowCount},202);
});
app.use(express.json({limit:"3mb"}));
app.use("/api/v1/auth",rateLimit({windowMs:60000,limit:60,handler:(_req,_res,next)=>next(new Fault(429,"rate_limited","Please try again shortly"))}),auth);
app.use("/api/v1",authenticate);
app.use("/api/v1/shipments",shipments);
app.use("/api/v1",operations);
app.use((_req,_res,next)=>next(new Fault(404,"not_found","Endpoint not found")));
const errors:ErrorRequestHandler=(error,req,res,_next)=>{
 let fault:Fault;
 if(error instanceof Fault) fault=error;
 else if(error instanceof ZodError) fault=new Fault(422,"validation_error",error.issues.map(i=>i.path.join(".")||"body").join(", ")+" contains invalid values");
 else if(error.code==="23505") fault=new Fault(409,"conflict","Record already exists or resource is assigned");
 else if(["23503","23514"].includes(error.code)) fault=new Fault(422,"constraint_violation","A referenced record or value is invalid");
 else if(error.type==="entity.too.large") fault=new Fault(413,"payload_too_large","Request is too large");
 else if(error.type==="entity.parse.failed") fault=new Fault(400,"bad_json","Malformed JSON");
 else{
  console.error(JSON.stringify({requestId:req.requestId,event:"service_failure",code:error.code||error.name}));
  fault=new Fault(503,"service_unavailable","Operation is temporarily unavailable");
 }
 res.status(fault.status).json({error:{code:fault.code,message:fault.message,requestId:req.requestId}});
};
app.use(errors);
