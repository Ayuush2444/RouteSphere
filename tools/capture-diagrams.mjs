import {chromium} from "playwright";
import {mkdir} from "node:fs/promises";
const output="evidence/00_project_overview";
const browser=await chromium.launch({channel:"msedge"});
const page=await browser.newPage({viewport:{width:1120,height:540}});
const figures=[
 {file:"system_architecture.png",title:"RouteSphere system architecture",subtitle:"Local application services and authoritative storage",
  rows:[
   ["Browser · five business roles","Next.js · dashboards","Express · business API","PostgreSQL · business records"],
   ["Express · simulation requests","FastAPI · GPS and route planning","PostgreSQL · history and projection"],
   ["PostgreSQL · pending notifications","BullMQ and Redis · retry queue","Worker · local notification delivery"]
  ]},
 {file:"service_communication.png",title:"RouteSphere service communication",subtitle:"A simulated GPS update, from driver to dispatcher",
  rows:[
   ["Driver dashboard","Express · assignment and input validation","FastAPI · internal service key","PostgreSQL transaction"],
   ["GPS event insertion","Timestamp and UUID comparison","Conditional latest-position update"],
   ["Dispatcher dashboard polls","Express · fleet access check","FastAPI · read latest projection","Map reads authoritative coordinates"]
  ]}
];
try{
 await mkdir(output,{recursive:true});
 for(const item of figures){
  await page.setContent(`<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
  body{font:16px "Segoe UI",sans-serif;color:#182139;background:#f6f7fb;margin:0;padding:39px;box-sizing:border-box}
  h1{font-size:35px;letter-spacing:-.04em;margin:0 0 6px}p{color:#53637c;margin:0 0 33px}
  .row{display:flex;align-items:stretch;margin:18px 0;gap:10px}
  strong{flex:1;display:flex;align-items:center;justify-content:center;background:white;border:1px solid #d9e0ee;padding:18px 12px;text-align:center;border-radius:9px;min-height:42px}
  span{display:flex;align-items:center;color:#6047db;font-size:24px}
  </style></head><body><h1>${item.title}</h1><p>${item.subtitle}</p>
  ${item.rows.map(row=>'<div class="row">'+row.map(node=>'<strong>'+node+'</strong>').join('<span>→</span>')+'</div>').join("")}</body></html>`);
  await page.screenshot({path:output+"/"+item.file});
 }
}finally{await browser.close();}

