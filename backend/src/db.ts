import pg, {type PoolClient} from "pg";
export const db = new pg.Pool({connectionString:process.env.DATABASE_URL, connectionTimeoutMillis:2500, statement_timeout:5000});
db.on("error", err => console.error(JSON.stringify({event:"db_pool_error",code:err.name})));
export async function transaction<T>(work:(client:PoolClient)=>Promise<T>):Promise<T>{
  const client=await db.connect();
  try{
    await client.query("BEGIN");
    const result=await work(client);
    await client.query("COMMIT");
    return result;
  } catch(error){
    await client.query("ROLLBACK").catch(()=>{});
    throw error;
  } finally{client.release();}
}
