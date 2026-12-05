import {Router,type Request,type Response,type NextFunction} from "express";
import jwt from "jsonwebtoken";
import {randomBytes,randomUUID} from "node:crypto";
import type {PoolClient} from "pg";
import {z} from "zod";
import {db,transaction} from "./db.js";
import {digest,hashPassword,verifyPassword,secret} from "./security.js";
import {Fault,ok,text,roles,id,permit,type User} from "./http.js";
const router=Router();
const cookieOptions={httpOnly:true,sameSite:"strict" as const,secure:process.env.SECURE_COOKIE==="1",path:"/api/v1/auth"};
const profile="id,name,email,role,warehouse_id";
const invalid=()=>new Fault(401,"authentication_required","Sign in to continue");
const password=z.string().min(12).max(128);
const credentials=z.object({email:z.email().transform(s=>s.toLowerCase()),password:z.string().min(1).max(128)});
function cookie(req:Request){
 return req.headers.cookie?.split(/;\s*/).find(value=>value.startsWith("rs_refresh="))?.slice(11);
}
async function issue(c:PoolClient,user:User,family=randomUUID()){
 const token=randomBytes(32).toString("hex");
 await c.query("INSERT INTO refresh_tokens VALUES($1,$2,$3,now()+interval '7 days',NULL)",[digest(token),family,user.id]);
 return {token,access:jwt.sign({sub:String(user.id),sid:family},secret("JWT_SECRET"),{algorithm:"HS256",issuer:"routesphere",audience:"routesphere-web",expiresIn:"15m"}),user};
}
function respond(res:Response,session:Awaited<ReturnType<typeof issue>>){
 res.cookie("rs_refresh",session.token,{...cookieOptions,maxAge:604800000});
 return ok(res,{access:session.access,user:session.user});
}
router.post("/login",async(req,res)=>{
 const data=credentials.parse(req.body);
 const {rows:[row]}=await db.query("SELECT "+profile+",password_hash FROM users WHERE email=$1 AND active",[data.email]);
 if(!row || !verifyPassword(data.password,row.password_hash)) throw invalid();
 const {password_hash:_,...user}=row;
 respond(res,await transaction(c=>issue(c,user)));
});
router.post("/refresh",async(req,res)=>{
 const token=cookie(req);
 if(!token) throw invalid();
 const session=await transaction(async c=>{
  const {rows:[row]}=await c.query("SELECT * FROM refresh_tokens WHERE digest=$1 FOR UPDATE",[digest(token)]);
  if(!row) return null;
  if(row.revoked_at){
   await c.query("UPDATE refresh_tokens SET revoked_at=now() WHERE family=$1 AND revoked_at IS NULL",[row.family]);
   return null;
  }
  if(row.expires_at<=new Date()) return null;
  await c.query("UPDATE refresh_tokens SET revoked_at=now() WHERE digest=$1",[row.digest]);
  const {rows:[user]}=await c.query("SELECT "+profile+" FROM users WHERE id=$1 AND active",[row.user_id]);
  return user ? issue(c,user,row.family) : null;
 });
 if(!session) throw invalid();
 respond(res,session);
});
router.post("/logout",async(req,res)=>{
 const token=cookie(req);
 if(token) await db.query("UPDATE refresh_tokens SET revoked_at=now() WHERE revoked_at IS NULL AND family=(SELECT family FROM refresh_tokens WHERE digest=$1)",[digest(token)]);
 res.clearCookie("rs_refresh",cookieOptions);
 res.sendStatus(204);
});
router.post("/register",async(req,res)=>{
 const data=credentials.extend({name:text,password}).parse(req.body);
 const {rows:[user]}=await db.query("INSERT INTO users(email,name,password_hash,role) VALUES($1,$2,$3,'customer') RETURNING "+profile,[data.email,data.name,hashPassword(data.password)]);
 ok(res,user,201);
});
router.post("/reset/request",async(req,res)=>{
 const {email}=credentials.pick({email:true}).parse(req.body);
 const {rows:[user]}=await db.query("SELECT id FROM users WHERE email=$1 AND active",[email]);
 if(user){
  const token=randomBytes(32).toString("hex");
  await db.query("INSERT INTO password_resets(digest,user_id,expires_at) VALUES($1,$2,now()+interval '20 minutes')",[digest(token),user.id]);
  if(process.env.LOCAL_RESET==="1"){
   const {mkdir,appendFile}=await import("node:fs/promises");
   const dir=process.env.RESET_DIR||"data";
   await mkdir(dir,{recursive:true});
   await appendFile(dir+"/reset-mailbox.jsonl",JSON.stringify({email,token})+"\n",{mode:0o600});
  }
 }
 ok(res,{accepted:true},202);
});
router.post("/reset/confirm",async(req,res)=>{
 const data=z.object({token:z.string().regex(/^[a-f0-9]{64}$/),password}).parse(req.body);
 await transaction(async c=>{
  const {rows:[row]}=await c.query("UPDATE password_resets SET used_at=now() WHERE digest=$1 AND used_at IS NULL AND expires_at>now() RETURNING user_id",[digest(data.token)]);
  if(!row) throw new Fault(400,"reset_invalid","Reset code is invalid or expired");
  await c.query("UPDATE users SET password_hash=$1 WHERE id=$2",[hashPassword(data.password),row.user_id]);
  await c.query("UPDATE refresh_tokens SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL",[row.user_id]);
 });
 res.sendStatus(204);
});
export async function authenticate(req:Request,_res:Response,next:NextFunction){
 const token=req.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
 if(!token) throw invalid();
 let claims:jwt.JwtPayload;
 try{claims=jwt.verify(token,secret("JWT_SECRET"),{algorithms:["HS256"],issuer:"routesphere",audience:"routesphere-web"}) as jwt.JwtPayload;}catch{throw invalid();}
 const {rows:[user]}=await db.query("SELECT "+profile+" FROM users WHERE id=$1 AND active AND EXISTS(SELECT 1 FROM refresh_tokens WHERE user_id=users.id AND family=$2 AND revoked_at IS NULL AND expires_at>now())",[claims.sub,claims.sid]);
 if(!user) throw invalid();
 req.user=user;
 next();
}
router.get("/profile",authenticate,(req,res)=>{ok(res,req.user);});
router.patch("/profile",authenticate,async(req,res)=>{
 const {name}=z.object({name:text}).parse(req.body);
 const {rows:[user]}=await db.query("UPDATE users SET name=$1 WHERE id=$2 RETURNING "+profile,[name,req.user.id]);
 ok(res,user);
});
router.get("/users",authenticate,permit("admin"),async(_req,res)=>{ok(res,(await db.query("SELECT "+profile+",active FROM users ORDER BY id LIMIT 100")).rows);});
router.patch("/users/:id",authenticate,permit("admin"),async(req,res)=>{
 const userId=id.parse(req.params.id);
 const data=z.object({active:z.boolean(),role:z.enum(roles),warehouse_id:id.nullable().default(null)}).parse(req.body);
 if(userId===req.user.id) throw new Fault(409,"self_update","Your own privileges cannot be changed here");
 await transaction(async c=>{
  await c.query("UPDATE users SET active=$1,role=$2,warehouse_id=$3 WHERE id=$4",[data.active,data.role,data.warehouse_id,userId]);
  if(data.role==="driver") await c.query("INSERT INTO drivers(user_id,license_ref) VALUES($1,$2) ON CONFLICT(user_id) DO NOTHING",[userId,"LOCAL-"+userId]);
  await c.query("UPDATE refresh_tokens SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL",[userId]);
 });
 res.sendStatus(204);
});
export {router as auth};
