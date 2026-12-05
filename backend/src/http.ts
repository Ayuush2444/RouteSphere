import type {Request,Response,NextFunction} from "express";
import {z} from "zod";
export const roles=["dispatcher","driver","warehouse","customer","admin"] as const;
export type User={id:number;name:string;email:string;role:typeof roles[number];warehouse_id:number|null};
declare global{namespace Express{interface Request{user:User;requestId:string}}}
export class Fault extends Error{
 constructor(public status:number,public code:string,message:string){super(message);}
}
export function permit(...allowed:User["role"][]){
 return (req:Request,_res:Response,next:NextFunction)=>{
  if(!allowed.includes(req.user.role)) throw new Fault(403,"forbidden","This action is unavailable for your role");
  next();
 };
}
export const id=z.coerce.number().int().positive().max(2147483647);
export const text=z.string().trim().min(1).max(240);
export const date=z.iso.datetime({offset:true});
export const page=z.object({page:z.coerce.number().int().min(1).max(10000).default(1),limit:z.coerce.number().int().min(1).max(100).default(15),search:z.string().max(120).default(""),sort:z.enum(["newest","oldest","due"]).default("newest")});
export function ok(res:Response,data:unknown,status=200){return res.status(status).json({data});}
export function missing(){return new Fault(404,"not_found","Record not found");}
export function conflict(message:string){return new Fault(409,"conflict",message);}
