import type {PoolClient} from "pg";
import {conflict,type User} from "./http.js";
export const statuses=["pending","ready","assigned","in_transit","delayed","delivered","failed","cancelled"] as const;
export type Status=typeof statuses[number];
const transitions:Partial<Record<Status,Status[]>>={
 pending:["ready","cancelled"],ready:["assigned","cancelled"],assigned:["in_transit","cancelled"],
 in_transit:["delayed","delivered","failed"],delayed:["in_transit","delivered","failed"]
};
export function checkTransition(from:Status,to:Status){
 if(!transitions[from]?.includes(to)) throw conflict("Shipment cannot move from "+from+" to "+to);
}
export function scope(user:User,parameter:number){
 if(user.role==="customer") return {sql:"s.customer_id=$"+parameter,value:user.id};
 if(user.role==="warehouse") return {sql:"s.warehouse_id=$"+parameter,value:user.warehouse_id};
 if(user.role==="driver") return {sql:"EXISTS(SELECT 1 FROM assignments scoped_assignment WHERE scoped_assignment.shipment_id=s.id AND scoped_assignment.driver_id=$"+parameter+" AND (scoped_assignment.ended_at IS NULL OR s.status IN ('delivered','failed')))",value:user.id};
 return {sql:"TRUE",value:undefined};
}
export async function recordStatus(c:PoolClient,shipment:{id:number;customer_id:number;tracking:string;status:Status},status:Status,actor:number|null,requestId:string,note?:string){
 checkTransition(shipment.status,status);
 await c.query("UPDATE shipments SET status=$1 WHERE id=$2",[status,shipment.id]);
 await c.query("INSERT INTO status_history(shipment_id,status,actor_id,note) VALUES($1,$2,$3,$4)",[shipment.id,status,actor,note??null]);
 await c.query("INSERT INTO audit_log(actor_id,action,entity_id,request_id) VALUES($1,$2,$3,$4)",[actor,"shipment."+status,String(shipment.id),requestId]);
 await c.query("INSERT INTO notifications(user_id,message) VALUES($1,$2)",[shipment.customer_id,shipment.tracking+" · "+status.replace("_"," ")]);
 if(status==="in_transit") await c.query("UPDATE assignments SET started_at=COALESCE(started_at,now()) WHERE shipment_id=$1 AND ended_at IS NULL",[shipment.id]);
 if(["delivered","failed","cancelled"].includes(status)) await c.query("UPDATE assignments SET ended_at=now() WHERE shipment_id=$1 AND ended_at IS NULL",[shipment.id]);
}
