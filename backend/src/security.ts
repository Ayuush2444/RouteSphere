import {createHash,randomBytes,scryptSync,timingSafeEqual} from "node:crypto";
export function digest(value:string){return createHash("sha256").update(value).digest("hex");}
export function hashPassword(password:string){
  const salt=randomBytes(16).toString("hex");
  return salt+":"+scryptSync(password,salt,64).toString("hex");
}
export function verifyPassword(password:string,encoded:string){
  const [salt,hash]=encoded.split(":");
  return timingSafeEqual(scryptSync(password,salt,64),Buffer.from(hash,"hex"));
}
export function secret(name:string){
  const value=process.env[name];
  if(!value || value.length<32) throw new Error("Missing or weak configuration for "+name);
  return value;
}
