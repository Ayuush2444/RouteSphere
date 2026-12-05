import {readdirSync,readFileSync} from "node:fs";
import {join} from "node:path";
const excluded=new Set([".git",".venv",".cache","node_modules","data","evidence",".next","__pycache__"]);
const rules=[/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/, /\bAKIA[A-Z0-9]{16}\b/, /\bgh[pousr]_[A-Za-z0-9]{30,}\b/];
let files=0,findings=0;
function scan(path){
 for(const entry of readdirSync(path,{withFileTypes:true})){
  const location=join(path,entry.name);
  if(entry.isDirectory()&&!excluded.has(entry.name))scan(location);
  if(!entry.isFile()||entry.name===".env"||!(/\.(ts|tsx|js|mjs|json|ya?ml|env|example|py|sql|ps1|conf)$/.test(entry.name)))continue;
  files++;
  if(rules.some(rule=>rule.test(readFileSync(location,"utf8")))){
   console.error("Potential credential in "+location);
   findings++;
  }
 }
}
scan(".");
console.log(JSON.stringify({files,findings}));
process.exitCode=findings?1:0;
