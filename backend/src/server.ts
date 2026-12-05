import {app} from "./app.js";
import {db} from "./db.js";
import {secret} from "./security.js";
for(const name of ["JWT_SECRET","TRACKING_KEY","WEBHOOK_SECRET"]) secret(name);
const server=app.listen(Number(process.env.PORT||4310),process.env.BIND_HOST||"127.0.0.1",()=>console.log(JSON.stringify({event:"api_started"})));
function shutdown(){server.close(()=>void db.end());}
process.once("SIGINT",shutdown);
process.once("SIGTERM",shutdown);
