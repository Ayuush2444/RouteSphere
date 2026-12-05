import {readdir,readFile} from "node:fs/promises";
import {db,transaction} from "./db.js";
const dir=new URL("../../database/",import.meta.url);
try{
  await transaction(async(client)=>{
    await client.query("SELECT pg_advisory_xact_lock(4310)");
    await client.query("CREATE TABLE IF NOT EXISTS migrations(name text PRIMARY KEY,applied_at timestamptz DEFAULT now())");
    for(const file of (await readdir(dir)).filter(name=>name.endsWith(".sql")).sort()){
      if((await client.query("SELECT 1 FROM migrations WHERE name=$1",[file])).rowCount) continue;
      await client.query(await readFile(new URL(file,dir),"utf8"));
      await client.query("INSERT INTO migrations(name) VALUES ($1)",[file]);
      console.log("Applied",file);
    }
  });
} finally{await db.end();}

