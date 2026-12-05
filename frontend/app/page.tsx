"use client";
import {useEffect,useRef,useState,type FormEvent,type ReactNode} from "react";
import {QueryClient,QueryClientProvider,useQuery,useQueryClient} from "@tanstack/react-query";
import {Activity,ArrowLeft,ArrowRight,Bell,Box,ChevronLeft,ChevronRight,CircleHelp,Layers3,LayoutDashboard,LogOut,MapPin,Menu,Package,Plus,Route,Search,Truck,Users,Warehouse,Wrench,X,type LucideIcon} from "lucide-react";
import {z} from "zod";

type User={name:string;email:string;role:string};
type Session={access:string;user:User};
type Shipment={id:number;tracking:string;sender:string;receiver:string;pickup:string;destination:string;status:string;priority:string;due_at:string;weight_kg:string;volume_m3:string};
type Position={vehicle_id:number;plate:string;lat:number;lon:number;occurred_at:string};
type RouteRecord={id:number;name:string;plan:{feasible?:boolean;distance_km?:number;duration_min?:number;stops?:{id:string;lat:number;lon:number;arrival_min:number;load_kg:number}[];unassigned?:{id:string;reason:string}[]}};
type Row=Record<string,string|number|boolean|null>;
type Detail=Shipment&{history:{status:string;note:string|null;created_at:string}[];stops:{kind:string;lat:number;lon:number;completed_at:string|null}[];items:{description:string;quantity:number}[];proof?:{recipient:string};assignment?:{route_name:string|null};activity:{action:string;barcode:string;created_at:string}[]};

async function api<T>(path:string,token?:string,body?:unknown,method=body?"POST":"GET",headers:Record<string,string>={}):Promise<T>{
 const res=await fetch("/api/v1"+path,{method,headers:{...(body?{"content-type":"application/json"}:{}),...(token?{authorization:"Bearer "+token}:{}),...headers},body:body?JSON.stringify(body):undefined});
 if(!res.ok){
  const data=await res.json().catch(()=>null);
  throw new Error(data?.error?.message||"The request could not be completed");
 }
 if(res.status===204)return undefined as T;
 return (await res.json()).data;
}
const roleNames:Record<string,string>={dispatcher:"Dispatch",driver:"Driver",warehouse:"Warehouse",customer:"Customer tracking",admin:"Fleet administration"};
const statusLabel=(status:string)=>status.replaceAll("_"," ");
const displayDate=(value:string)=>new Date(value).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
const loginSchema=z.object({email:z.email(),password:z.string().min(1)});
export default function Page(){
 const [client]=useState(()=>new QueryClient({defaultOptions:{queries:{retry:false,staleTime:5000}}}));
 return <QueryClientProvider client={client}><Workspace/></QueryClientProvider>;
}
function Workspace(){
 const [session,setSession]=useState<Session|null>(null);
 const [loading,setLoading]=useState(true);
 const queryClient=useQueryClient();
 const refresh=useRef<Promise<Session>|null>(null);
 useEffect(()=>{
  refresh.current??=api<Session>("/auth/refresh",undefined,{}); 
  refresh.current.then(setSession).catch(()=>{}).finally(()=>setLoading(false));
 },[]);
 useEffect(()=>{
  if(!session)return;
  const timer=setTimeout(()=>{api<Session>("/auth/refresh",undefined,{}).then(setSession).catch(()=>{queryClient.clear();setSession(null);});},12*60*1000);
  return ()=>clearTimeout(timer);
 },[session,queryClient]);
 if(loading)return <main className="auth-shell"><p role="status">Loading workspace…</p></main>;
 if(!session)return <Login onLogin={setSession}/>;
 return <Dashboard session={session} logout={async()=>{await api("/auth/logout",undefined,{});queryClient.clear();setSession(null);}}/>;
}
function Brand(){return <div className="brand"><span className="brand-icon"><Layers3 size={21}/></span><span>Route<span>Sphere</span></span></div>;}
function Login({onLogin}:{onLogin:(s:Session)=>void}){
 const [mode,setMode]=useState("Sign in");
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setMessage("");setBusy(true);
  const data=Object.fromEntries(new FormData(event.currentTarget));
  try{
   if(mode==="Sign in")onLogin(await api<Session>("/auth/login",undefined,loginSchema.parse(data)));
   else if(mode==="Create account"){await api("/auth/register",undefined,data);setMode("Sign in");setMessage("Account created. Sign in to continue.");}
   else if(mode==="Reset password"){await api("/auth/reset/request",undefined,data);setMode("Confirm reset");setMessage("If an account exists, its reset code is in the local development mailbox.");}
   else {await api("/auth/reset/confirm",undefined,data);setMode("Sign in");setMessage("Password updated.");}
  }catch(error){setMessage(error instanceof z.ZodError?"Enter your email and password.":(error as Error).message);}finally{setBusy(false);}
 }
 return <main className="auth-shell"><div className="auth-panel"><Brand/><h1>{mode}</h1><p>Fleet, dispatch and delivery operations</p>
 <form onSubmit={submit}>
 {mode==="Create account"&&<label>Name<input name="name" required/></label>}
 {mode==="Confirm reset"?<label>Reset code<input name="token" required/></label>:<label>Email<input name="email" type="email" autoComplete="username" placeholder="you@example.com" required/></label>}
 {mode!=="Reset password"&&<label>Password<input name="password" type="password" autoComplete={mode==="Sign in"?"current-password":"new-password"} required/></label>}
 <button className="primary" disabled={busy}>{busy?"Working…":mode}<ArrowRight size={16}/></button></form>
 {message&&<p role="status" className="notice">{message}</p>}
 <div className="auth-links">{(mode==="Sign in"?["Create account","Reset password"]:["Sign in"]).map(value=><button key={value} onClick={()=>{setMode(value);setMessage("");}}>{value}</button>)}</div>
 </div><div className="auth-visual"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><Route size={100} strokeWidth={1}/><h2>Every delivery in view.</h2></div></main>;
}
function Dashboard({session,logout}:{session:Session;logout:()=>Promise<void>}){
 const {access,user}=session;
 const queryClient=useQueryClient();
 const [section,setSection]=useState("Overview");
 const [mobile,setMobile]=useState(false);
 const [search,setSearch]=useState("");
 const [status,setStatus]=useState("");
 const [page,setPage]=useState(1);
 const [selected,setSelected]=useState<number|null>(null);
 const [dialog,setDialog]=useState("");
 const [message,setMessage]=useState("");
 const [mapMode,setMapMode]=useState(true);
 const [busy,setBusy]=useState(false);
 const operational=user.role==="dispatcher"||user.role==="admin";
 const query=<T,>(key:string,path:string,enabled=true,poll=0)=>useQuery({queryKey:[key,access,path],queryFn:()=>api<T>(path,access),enabled,refetchInterval:poll||false});
 const shipments=query<{items:Shipment[];total:number}>("shipments","/shipments?"+new URLSearchParams({page:String(page),limit:"8",search,...(status?{status}:{})}),section==="Overview"||section==="Shipments");
 const summary=query<{status:string;count:number}[]>("summary","/shipments/summary",section==="Overview");
 const analytics=query<Row>("analytics","/analytics",operational&&section==="Overview");
 const fleet=query<Position[]>("positions","/fleet/positions",operational&&section==="Overview",5000);
 const notices=query<Row[]>("notifications","/notifications",true,15000);
 const vehicles=query<Row[]>("vehicles","/vehicles",operational&&(section==="Fleet"||section==="Maintenance"||dialog==="Assign dispatch"));
 const drivers=query<Row[]>("drivers","/drivers",operational&&(section==="Drivers"||dialog==="Assign dispatch"));
 const routes=query<Row[]>("routes","/routes",section==="Routes"||dialog==="Assign dispatch");
 const routePlans=query<RouteRecord[]>("route-plans","/routes",section==="Routes");
 const inventory=query<Row[]>("inventory","/warehouse/inventory",user.role==="warehouse"&&section==="Inventory");
 const accounts=query<Row[]>("accounts","/auth/users",user.role==="admin"&&section==="Accounts");
 const maintenance=query<Row[]>("maintenance","/maintenance",user.role==="admin"&&section==="Maintenance");
 const customers=query<Row[]>("customers","/customers",dialog==="New shipment");
 const warehouses=query<Row[]>("warehouses","/warehouses",dialog==="New shipment");
 const detail=query<Detail>("detail","/shipments/"+selected,selected!==null);
 const location=query<{lat:number;lon:number;occurred_at:string}|Position[]|null>("location","/shipments/"+selected+"/tracking",selected!==null,5000);
 const eta=query<{eta:string|null;reason?:string}>("eta","/shipments/"+selected+"/eta",selected!==null,5000);
 const list=shipments.data?.items||[];
 const nav:ReadonlyArray<readonly [string,LucideIcon]> = [["Overview",LayoutDashboard],["Shipments",Package],...(operational?([["Fleet",Truck],["Drivers",Users],["Routes",Route]] as const):user.role==="driver"?([["Routes",Route]] as const):user.role==="warehouse"?([["Inventory",Warehouse]] as const):[]),...(user.role==="admin"?([["Maintenance",Wrench],["Accounts",Users]] as const):[]),["Notifications",Bell],["Profile",CircleHelp]] as const;
 function change(next:string){setSection(next);setMobile(false);setSelected(null);setMessage("");}
 async function act(work:()=>Promise<unknown>,success:string,close=false){
  setBusy(true);setMessage("");
  try{await work();await queryClient.invalidateQueries();setMessage(success);if(close)setDialog("");}
  catch(error){setMessage((error as Error).message);}finally{setBusy(false);}
 }
 function submit(event:FormEvent<HTMLFormElement>,work:(data:Record<string,FormDataEntryValue>)=>Promise<unknown>){
  event.preventDefault();
  const data=Object.fromEntries(new FormData(event.currentTarget));
  void act(()=>work(data),"Changes saved",true);
 }
 const statusCount=(key:string)=>summary.data?.find(item=>item.status===key)?.count||0;
 const total=summary.data?.reduce((sum,item)=>sum+item.count,0)||0;
 const heading=section==="Overview"?(user.role==="dispatcher"?"Dispatch overview":roleNames[user.role]+" overview"):section;
 const dateValue=(value:FormDataEntryValue)=>new Date(String(value)).toISOString();
 return <div className="app-shell">
 <aside className={mobile?"sidebar open":"sidebar"}><Brand/><span className="nav-label">Workspace</span>
 <nav aria-label="Workspace">{nav.map(([label,Icon])=><button key={label} onClick={()=>change(label)} aria-current={section===label?"page":undefined}><Icon size={18}/>{label}{label==="Notifications"&&!!notices.data?.some(n=>!n.read_at)&&<i/>}</button>)}</nav>
 <div className="side-footer"><span className="workspace-dot"/><div><strong>Local workspace</strong><small>Synthetic data</small></div></div></aside>
 <div className="content"><header className="topbar"><button className="icon mobile-menu" aria-label="Toggle navigation" onClick={()=>setMobile(!mobile)}><Menu size={20}/></button><div className="crumb">{roleNames[user.role]} <span>/</span> {section}</div>
 <div className="top-actions"><button className="icon" aria-label="Notifications" onClick={()=>change("Notifications")}><Bell size={19}/></button><button className="avatar" aria-label="Profile" onClick={()=>change("Profile")}>{user.name.split(" ").slice(0,2).map(x=>x[0]).join("")}</button><button className="icon" aria-label="Sign out" onClick={()=>void act(logout,"Signed out")}><LogOut size={17}/></button></div></header>
 <main><div className="page-heading"><div><h1>{heading}</h1><p>{section==="Overview"?"Monitor shipments and manage today’s operations.":section==="Shipments"?"Search, review and manage shipment records.":roleNames[user.role]+" workspace"}</p></div>
 {user.role==="dispatcher"&&["Overview","Shipments"].includes(section)&&<button className="primary" onClick={()=>setDialog("New shipment")}><Plus size={17}/> New shipment</button>}
 {user.role==="admin"&&["Fleet","Maintenance"].includes(section)&&<button className="primary" onClick={()=>setDialog(section==="Fleet"?"Register vehicle":"Schedule maintenance")}><Plus size={17}/>{section==="Fleet"?"Register vehicle":"Schedule maintenance"}</button>}
 {user.role==="dispatcher"&&section==="Routes"&&<button className="primary" onClick={()=>setDialog("Optimize route")}><Route size={17}/> Optimize route</button>}</div>
 {message&&!dialog&&selected===null&&<div className="notice" role="status">{message}<button className="icon" aria-label="Dismiss message" onClick={()=>setMessage("")}><X size={15}/></button></div>}
 {section==="Overview"&&<><div className="metrics">{[["Total shipments",total,Box,"violet"],["In transit",statusCount("in_transit"),Truck,"blue"],["Delivered",statusCount("delivered"),Package,"green"],["Delayed",statusCount("delayed"),Activity,"orange"]].map(([label,value,Icon,color])=>{const MetricIcon=Icon as typeof Box;return <article key={String(label)} className="metric"><span className={"metric-icon "+color}><MetricIcon size={20}/></span><p>{String(label)}</p><strong>{summary.isPending?"…":String(value)}</strong></article>;})}</div>
 {summary.isError&&<p role="alert">{summary.error.message}</p>}
 {operational&&<section className="panel map-panel"><div className="panel-heading"><div><h2>Fleet overview</h2><p>Simulated positions · San Francisco</p></div><div className="switch"><button aria-pressed={mapMode} onClick={()=>setMapMode(true)}>Map</button><button aria-pressed={!mapMode} onClick={()=>setMapMode(false)}>List</button></div></div>
 <div className="fleet-layout">{mapMode?<FleetMap positions={fleet.data||[]}/>:<div className="fleet-list"><Data rows={(fleet.data||[]).map(p=>({vehicle:p.plate,latitude:p.lat.toFixed(4),longitude:p.lon.toFixed(4),updated:displayDate(p.occurred_at)}))}/></div>}
 <div className="availability"><h3>Availability</h3><p><span>Vehicles</span><strong>{analytics.data?.available_vehicles??"—"}</strong></p><p><span>Drivers</span><strong>{analytics.data?.available_drivers??"—"}</strong></p><p><span>Active dispatches</span><strong>{analytics.data?.active_assignments??"—"}</strong></p><p><span>Maintenance due</span><strong>{analytics.data?.maintenance_due??"—"}</strong></p>{fleet.isError&&<small role="alert">{fleet.error.message}</small>}</div></div></section>}</>}
 {["Overview","Shipments"].includes(section)&&<section className="panel"><div className="panel-heading"><div><h2>{user.role==="driver"?"Assigned shipments":user.role==="warehouse"?"Warehouse shipments":"Shipments"}</h2><p>{shipments.data?.total??0} records</p></div><div className="filters"><label className="search"><Search size={17}/><input aria-label="Search shipments" placeholder="Search tracking or destination" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/></label><select aria-label="Shipment status" value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}><option value="">All statuses</option>{["pending","ready","assigned","in_transit","delayed","delivered","failed","cancelled"].map(s=><option key={s} value={s}>{statusLabel(s)}</option>)}</select></div></div>
 {shipments.isPending?<p className="placeholder" role="status">Loading shipments…</p>:shipments.isError?<p className="placeholder" role="alert">{shipments.error.message}</p>:list.length===0?<p className="placeholder">No shipments match your filters.</p>:<div className="table-scroll"><table><thead><tr><th>Tracking</th><th>Sender</th><th>Destination</th><th>Status</th><th>Delivery window</th><th><span className="sr-only">Details</span></th></tr></thead><tbody>{list.map(s=><tr key={s.id}><td><button className="tracking" onClick={()=>{setMessage("");setSelected(s.id);}}>{s.tracking}</button></td><td>{s.sender}</td><td>{s.destination}</td><td><Badge status={s.status}/></td><td>{displayDate(s.due_at)}</td><td><button className="icon" aria-label={"Open "+s.tracking} onClick={()=>{setMessage("");setSelected(s.id);}}><ArrowRight size={16}/></button></td></tr>)}</tbody></table></div>}
 <div className="pagination"><span>Page {page} of {Math.max(1,Math.ceil((shipments.data?.total||0)/8))}</span><button className="icon" aria-label="Previous page" disabled={page<=1} onClick={()=>setPage(page-1)}><ChevronLeft size={18}/></button><button className="icon" aria-label="Next page" disabled={page*8>=(shipments.data?.total||0)} onClick={()=>setPage(page+1)}><ChevronRight size={18}/></button></div></section>}
 {section==="Fleet"&&<PanelData title="Vehicles" query={vehicles} actions={user.role==="admin"?row=><button className="secondary" onClick={()=>setDialog("Edit vehicle:"+row.id)}>Edit</button>:undefined}/>}
 {section==="Drivers"&&<PanelData title="Drivers" query={drivers} actions={user.role==="admin"?row=><button className="secondary" onClick={()=>setDialog("Edit driver:"+row.user_id)}>Edit</button>:undefined}/>}
 {section==="Routes"&&<section className="panel"><div className="panel-heading"><h2>Route plans</h2></div>{routePlans.isPending?<p className="placeholder">Loading routes…</p>:routePlans.isError?<p role="alert" className="placeholder">{routePlans.error.message}</p>:routePlans.data?.length===0?<p className="placeholder">No routes found.</p>:routePlans.data?.map(record=><details className="route-plan" key={record.id}><summary>{record.name}</summary><RoutePlan record={record}/></details>)}</section>}
 {section==="Inventory"&&<PanelData title="On-hand inventory" query={inventory}/> }
 {section==="Accounts"&&<PanelData title="Accounts" query={accounts} actions={row=>row.email!==user.email&&<button className="secondary" onClick={()=>setDialog("Edit account:"+row.id)}>Edit</button>}/>}
 {section==="Maintenance"&&<PanelData title="Maintenance schedule" query={maintenance} actions={row=>!row.completed_at&&<button disabled={busy} className="secondary" onClick={()=>void act(()=>api("/maintenance/"+row.id,access,{},"PATCH"),"Maintenance completed")}>Complete</button>}/>}
 {section==="Notifications"&&<PanelData title="Inbox" query={notices} actions={row=>!row.read_at&&<button disabled={busy} className="secondary" onClick={()=>void act(()=>api("/notifications/"+row.id,access,{},"PATCH"),"Notification read")}>Mark read</button>}/>}
 {section==="Profile"&&<section className="panel profile"><h2>{user.email}</h2><form onSubmit={e=>submit(e,d=>api("/auth/profile",access,d,"PATCH"))}><label>Display name<input name="name" defaultValue={user.name} required maxLength={240}/></label><button className="primary" disabled={busy}>Save profile</button></form></section>}
 </main></div>
 {selected!==null&&!dialog&&<Modal title={detail.data?.tracking||"Shipment details"} close={()=>{setSelected(null);setMessage("");}}>
 {message&&<p className="notice" role="status">{message}</p>}{detail.isPending?<p>Loading shipment…</p>:detail.isError?<p role="alert">{detail.error.message}</p>:detail.data&&(()=>{
 const d=detail.data;
 const local=Array.isArray(location.data)?location.data[0]:location.data;
 const post=(path:string,body:unknown)=>api("/shipments/"+d.id+path,access,body);
 const operation=(path:string,body:unknown,label:string)=><button className="secondary" disabled={busy} onClick={()=>void act(()=>post(path,body),label)}>{label}</button>;
 return <><Badge status={d.status}/><dl><dt>Pickup</dt><dd>{d.pickup}</dd><dt>Destination</dt><dd>{d.destination}</dd><dt>Recipient</dt><dd>{d.receiver}</dd><dt>Weight</dt><dd>{d.weight_kg} kg</dd><dt>Route</dt><dd>{d.assignment?.route_name||"Unassigned"}</dd><dt>ETA</dt><dd>{eta.data?.eta?displayDate(eta.data.eta):eta.data?.reason||"Unavailable"}</dd></dl>
 {local&&<p><MapPin size={16}/> {Number(local.lat).toFixed(4)}, {Number(local.lon).toFixed(4)} · {displayDate(local.occurred_at)}</p>}
 <h3>Stops</h3><ol>{d.stops.map(s=><li key={s.kind}>{s.kind} {s.completed_at?"· completed":""}</li>)}</ol>
 <h3>Timeline</h3><ul className="timeline">{d.history.map((h,index)=><li key={index}><Badge status={h.status}/> <small>{displayDate(h.created_at)}</small>{h.note&&<p>{h.note}</p>}</li>)}</ul>
 {d.proof&&<button className="secondary" onClick={()=>void act(async()=>{const res=await fetch("/api/v1/shipments/"+d.id+"/proof",{headers:{authorization:"Bearer "+access}});if(!res.ok)throw new Error("Proof is unavailable");const url=URL.createObjectURL(await res.blob());const link=document.createElement("a");link.href=url;link.download=d.tracking+"-proof";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},"Proof downloaded")}>Download proof</button>}
 <div className="row-actions">
 {user.role==="dispatcher"&&d.status==="pending"&&operation("/status",{status:"ready"},"Mark ready")}
 {user.role==="dispatcher"&&d.status==="ready"&&<button className="primary" onClick={()=>setDialog("Assign dispatch")}>Assign dispatch</button>}
 {user.role==="dispatcher"&&["pending","ready","assigned"].includes(d.status)&&<button className="secondary" onClick={()=>setDialog("Cancel shipment")}>Cancel shipment</button>}
 {user.role==="driver"&&d.status==="assigned"&&operation("/status",{status:"in_transit"},"Start trip")}
 {user.role==="driver"&&["in_transit","delayed"].includes(d.status)&&<>{operation("/stops/pickup",{},"Complete pickup")}{operation("/stops/delivery",{},"Complete delivery stop")}{d.status==="in_transit"&&operation("/status",{status:"delayed",note:"Driver reported a delay"},"Report delay")}{d.status==="delayed"&&operation("/status",{status:"in_transit"},"Resume trip")}{operation("/gps",{event_id:crypto.randomUUID(),lat:37.76+Math.random()*.03,lon:-122.47+Math.random()*.05,occurred_at:new Date().toISOString()},"Simulate GPS")}<button className="primary" onClick={()=>setDialog("Upload delivery proof")}>Upload delivery proof</button></>}
 {user.role==="warehouse"&&<>{["receive","load","unload","handover",...(d.status==="pending"?["prepare"]:[])].map(a=><span key={a}>{operation("/warehouse",{action:a},a)}</span>)}<button className="secondary" onClick={()=>setDialog("Scan package")}>Scan package</button></>}
 </div>{d.activity.length>0&&<><h3>Warehouse activity</h3><Data rows={d.activity}/></>}</>;
 })()}</Modal>}
 {dialog&&<Modal title={dialog.split(":")[0]} close={()=>{setDialog("");setMessage("");}}>{message&&<p className="notice" role="status">{message}</p>}
 {dialog==="New shipment"&&<form onSubmit={e=>submit(e,d=>api("/shipments",access,{...d,due_at:dateValue(d.due_at)}))}>
 <Select name="customer_id" label="Customer" rows={customers.data} value="id" caption="name"/><Select name="warehouse_id" label="Warehouse" rows={warehouses.data} value="id" caption="name"/>
 {["sender","receiver","pickup","destination","item"].map(name=><Field key={name} name={name} label={name}/>)}
 <Field name="quantity" label="Quantity" type="number"/><Field name="weight_kg" label="Weight (kg)" type="number" step=".01"/><Field name="volume_m3" label="Volume (m³)" type="number" step=".01"/>
 <label>Priority<select name="priority"><option>standard</option><option>urgent</option></select></label><Field name="due_at" label="Delivery deadline" type="datetime-local"/><button className="primary" disabled={busy}>Create shipment</button></form>}
 {dialog==="Assign dispatch"&&<form onSubmit={e=>submit(e,d=>api("/shipments/"+selected+"/assignment",access,{driver_id:d.driver_id,vehicle_id:d.vehicle_id,...(d.route_id?{route_id:d.route_id}:{})},"POST",{"idempotency-key":crypto.randomUUID()}))}><Select name="driver_id" label="Driver" rows={drivers.data?.filter(d=>!d.assigned)} value="user_id" caption="name"/><Select name="vehicle_id" label="Vehicle" rows={vehicles.data?.filter(v=>!v.assigned&&v.status==="available")} value="id" caption="plate"/><Select name="route_id" label="Route" rows={routes.data} value="id" caption="name" optional/><button className="primary" disabled={busy}>Confirm assignment</button></form>}
 {dialog==="Cancel shipment"&&<><p>Cancel this shipment and release any active assignment?</p><button className="primary" disabled={busy} onClick={()=>void act(()=>api("/shipments/"+selected,access,undefined,"DELETE"),"Shipment cancelled",true)}>Confirm cancellation</button></>}
 {dialog==="Scan package"&&<form onSubmit={e=>submit(e,d=>api("/shipments/"+selected+"/warehouse",access,{action:"scan",barcode:d.barcode}))}><Field name="barcode" label="Barcode"/><button className="primary" disabled={busy}>Record scan</button></form>}
 {dialog==="Upload delivery proof"&&<form onSubmit={e=>submit(e,async d=>{const file=d.file as File;if(file.size>2097152)throw new Error("File must be 2 MB or smaller");const base64=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=reject;reader.readAsDataURL(file);});return api("/shipments/"+selected+"/proof",access,{recipient:d.recipient,mime:file.type,base64});})}><Field name="recipient" label="Received by"/><label>Proof file<input name="file" type="file" accept="image/png,image/jpeg,.pdf,.txt" required/></label><button className="primary" disabled={busy}>Confirm delivery</button></form>}
 {(dialog==="Register vehicle"||dialog.startsWith("Edit vehicle:"))&&(()=>{const row=vehicles.data?.find(v=>String(v.id)===dialog.split(":")[1]);return <form onSubmit={e=>submit(e,d=>api("/vehicles"+(row?"/"+row.id:""),access,d,row?"PATCH":"POST"))}><Field name="plate" label="Registration plate" initial={row?.plate}/><Field name="type" label="Vehicle type" initial={row?.type}/><Field name="capacity_kg" label="Capacity (kg)" type="number" initial={row?.capacity_kg}/><label>Status<select name="status" defaultValue={String(row?.status||"available")}><option>available</option><option>maintenance</option><option>retired</option></select></label><button className="primary" disabled={busy}>Save vehicle</button></form>;})()}
 {dialog.startsWith("Edit driver:")&&<form onSubmit={e=>submit(e,d=>api("/drivers/"+dialog.split(":")[1],access,d,"PATCH"))}><Field name="license_ref" label="License reference" initial={drivers.data?.find(d=>String(d.user_id)===dialog.split(":")[1])?.license_ref}/><button className="primary" disabled={busy}>Save driver</button></form>}
 {dialog.startsWith("Edit account:")&&(()=>{const account=accounts.data?.find(row=>String(row.id)===dialog.split(":")[1]);return account&&<form onSubmit={e=>submit(e,d=>api("/auth/users/"+account.id,access,{role:d.role,active:d.active==="active",warehouse_id:d.warehouse_id?Number(d.warehouse_id):null},"PATCH"))}><label>Role<select name="role" defaultValue={String(account.role)}>{Object.keys(roleNames).map(role=><option key={role} value={role}>{roleNames[role]}</option>)}</select></label><label>Status<select name="active" defaultValue={account.active?"active":"inactive"}><option>active</option><option>inactive</option></select></label><label>Warehouse ID<input name="warehouse_id" type="number" min="1" defaultValue={String(account.warehouse_id??"")}/></label><button className="primary" disabled={busy}>Save account</button></form>;})()}
 {dialog==="Schedule maintenance"&&<form onSubmit={e=>submit(e,d=>api("/maintenance",access,{...d,due_at:dateValue(d.due_at)}))}><Select name="vehicle_id" label="Vehicle" rows={vehicles.data} value="id" caption="plate"/><Field name="description" label="Description"/><Field name="due_at" label="Due date" type="datetime-local"/><button className="primary" disabled={busy}>Schedule</button></form>}
 {dialog==="Optimize route"&&<form onSubmit={e=>submit(e,d=>api("/routes",access,{name:d.name,input:JSON.parse(String(d.input))}))}><Field name="name" label="Route name"/><label>Stops and constraints (JSON)<textarea name="input" rows={9} required defaultValue={JSON.stringify({depot:{lat:37.76,lon:-122.44},capacity:1000,stops:[{id:"pickup",lat:37.77,lon:-122.44,load_delta:25},{id:"delivery",lat:37.78,lon:-122.43,load_delta:-25,after:"pickup"}]},null,2)}/></label><button className="primary" disabled={busy}>Optimize and save</button></form>}
 </Modal>}
 </div>;
}
function RoutePlan({record}:{record:RouteRecord}){
 const stops=record.plan.stops||[];
 const spanX=Math.max(.001,Math.max(...stops.map(s=>s.lon))-Math.min(...stops.map(s=>s.lon)));
 const spanY=Math.max(.001,Math.max(...stops.map(s=>s.lat))-Math.min(...stops.map(s=>s.lat)));
 const points=stops.map(stop=>({...stop,x:25+(stop.lon-Math.min(...stops.map(s=>s.lon)))/spanX*350,y:145-(stop.lat-Math.min(...stops.map(s=>s.lat)))/spanY*120}));
 if(!stops.length&&!record.plan.unassigned?.length)return <p>No optimized stops saved.</p>;
 return <><p>{record.plan.feasible?"Feasible route":"Partial route"} · {record.plan.distance_km} km · {record.plan.duration_min} min</p>
 {points.length>0&&<div className="route-preview"><svg viewBox="0 0 400 170" role="img" aria-label="Schematic route path"><polyline points={points.map(p=>p.x+","+p.y).join(" ")} fill="none" stroke="#6b53dd" strokeWidth="3"/>{points.map((p,index)=><g key={p.id}><circle cx={p.x} cy={p.y} r="9" fill="#6047db"/><text x={p.x} y={p.y+4} fill="white" fontSize="9" textAnchor="middle">{index+1}</text></g>)}</svg><ol>{points.map(p=><li key={p.id}>{p.id} · {p.arrival_min} min · {p.load_kg} kg</li>)}</ol></div>}
 {record.plan.unassigned?.map(stop=><p key={stop.id}>Unassigned: {stop.id} · {stop.reason}</p>)}</>;
}
function Badge({status}:{status:string}){return <span className={"badge "+status}>{statusLabel(status)}</span>;}
function Field({name,label,type="text",step,initial}:{name:string;label:string;type?:string;step?:string;initial?:Row[string]}){
 return <label>{label}<input name={name} type={type} step={step} defaultValue={initial==null?undefined:String(initial)} required/></label>;
}
function Select({name,label,rows,value,caption,optional=false}:{name:string;label:string;rows?:Row[];value:string;caption:string;optional?:boolean}){
 return <label>{label}<select name={name} required={!optional} defaultValue=""><option value="">{optional?"None":"Choose "+label.toLowerCase()}</option>{rows?.map(row=><option key={String(row[value])} value={String(row[value])}>{String(row[caption])}</option>)}</select></label>;
}
function Modal({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{ref.current?.showModal();},[]);
 return <dialog ref={ref} onCancel={event=>{event.preventDefault();close();}} aria-label={title}><div className="dialog-head"><button className="icon" aria-label="Close dialog" onClick={close}><ArrowLeft size={19}/></button><h2>{title}</h2></div><div className="dialog-body">{children}</div></dialog>;
}
function Data({rows,actions}:{rows:Row[];actions?:(row:Row)=>ReactNode}){
 if(!rows.length)return <p className="placeholder">No records to display.</p>;
 const columns=Object.keys(rows[0]).filter(c=>c!=="plan");
 return <div className="table-scroll"><table><thead><tr>{columns.map(key=><th key={key}>{key.replaceAll("_"," ")}</th>)}{actions&&<th>Actions</th>}</tr></thead><tbody>{rows.map((row,index)=><tr key={String(row.id??index)}>{columns.map(key=><td key={key}>{row[key]===null?"—":typeof row[key]==="boolean"?(row[key]?"Yes":"No"):String(row[key])}</td>)}{actions&&<td>{actions(row)}</td>}</tr>)}</tbody></table></div>;
}
function PanelData({title,query,actions}:{title:string;query:{data?:Row[];isPending:boolean;isError:boolean;error:Error|null};actions?:(row:Row)=>ReactNode}){
 return <section className="panel"><div className="panel-heading"><h2>{title}</h2></div>{query.isPending?<p className="placeholder">Loading…</p>:query.isError?<p className="placeholder" role="alert">{query.error?.message}</p>:<Data rows={query.data||[]} actions={actions}/>}</section>;
}
function FleetMap({positions}:{positions:Position[]}){
 const [active,setActive]=useState<number>();
 const selected=positions.find(p=>p.vehicle_id===active);
 return <div className="fleet-map"><svg viewBox="0 0 700 256" preserveAspectRatio="xMidYMid slice" role="group" aria-label="Local schematic map of San Francisco fleet positions">
 <defs><pattern id="streets" width="26" height="22" patternTransform="rotate(-16)" patternUnits="userSpaceOnUse"><rect width="26" height="22" fill="#e9eef2"/><path d="M0 0H26M0 0V22" stroke="#fff" strokeWidth="4"/></pattern></defs>
 <rect width="700" height="256" fill="url(#streets)"/><path d="M575 0L552 48L584 78L607 104L595 143L630 179L619 222L650 256H700V0Z" fill="#d2e5f4"/>
 <path d="M0 164L124 122L195 135L265 97L360 90L494 53L566 11M16 238L153 196L278 173L403 126L553 93M246 0L273 67L307 106L335 161L380 256" fill="none" stroke="white" strokeWidth="7"/>
 <path d="M44 48L112 32L140 83L75 100Z M425 178L506 149L532 202L456 230Z" fill="#dbe9da"/>
 <g fill="#64748b" fontSize="12" fontFamily="sans-serif"><text x="195" y="70">Richmond</text><text x="434" y="50">North Beach</text><text x="454" y="133">SoMa</text><text x="216" y="208">Mission District</text><text x="620" y="77">Bay</text></g>
 {positions.map(p=>{const x=100+(p.lon+122.51)*4100;const y=220-(p.lat-37.73)*2200;return <g key={p.vehicle_id} role="button" tabIndex={0} aria-label={p.plate} onClick={()=>setActive(p.vehicle_id)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setActive(p.vehicle_id);}}} transform={"translate("+x+" "+y+")"} style={{cursor:"pointer"}}><circle r={active===p.vehicle_id?10:7} fill={active===p.vehicle_id?"#4c39ca":"#6651ea"} stroke="white" strokeWidth="2"><title>{p.plate}</title></circle></g>;})}
 </svg><div className="map-key"><MapPin size={15}/>{selected?selected.plate+" · "+displayDate(selected.occurred_at):positions.length+" tracked vehicles"}</div></div>;
}
