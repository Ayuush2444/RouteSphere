import {createHash} from "node:crypto";
import {Fault} from "./http.js";
export function geocode(address:string){
 const bytes=createHash("sha256").update(address.toLowerCase()).digest();
 return {lat:37.73+bytes[0]/255*.085,lon:-122.51+bytes[1]/255*.12,provider:"local mock"};
}
export function mockLabel(tracking:string,destination:string){
 return {provider:"local mock",tracking,label:"ROUTESPHERE DEMO\n"+tracking+"\n"+destination};
}
export async function tracking(path:string,requestId:string,body?:unknown){
 try{
  const result=await fetch((process.env.TRACKING_URL||"http://127.0.0.1:4311")+path,{
   method:body===undefined?"GET":"POST",headers:{"content-type":"application/json","x-service-key":process.env.TRACKING_KEY||"","x-request-id":requestId},
   body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(3500)
  });
  if(!result.ok){
   if(result.status===422) throw new Fault(422,"tracking_invalid","Tracking service rejected this input");
   if(result.status===404) throw new Fault(404,"tracking_missing","Tracking record not found");
   throw new Error("upstream");
  }
  return result.json();
 }catch(error){
  if(error instanceof Fault) throw error;
  throw new Fault(503,"tracking_unavailable","Tracking service is temporarily unavailable");
 }
}
