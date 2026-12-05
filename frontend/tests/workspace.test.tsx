// @vitest-environment jsdom
import {cleanup,fireEvent,render,screen} from "@testing-library/react";
import {afterEach,expect,test,vi} from "vitest";
import Page from "../app/page";

function response(status:number,body:unknown){
 return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
}
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
test("workspace handles unauthenticated refresh and invalid login",async()=>{
 const fetcher=vi.fn()
  .mockResolvedValueOnce(response(401,{error:{message:"Sign in to continue"}}))
  .mockResolvedValueOnce(response(401,{error:{message:"Sign in to continue"}}));
 vi.stubGlobal("fetch",fetcher);
 render(<Page/>);
 await screen.findByRole("heading",{name:"Sign in"});
 fireEvent.change(screen.getByLabelText("Email"),{target:{value:"name@demo.invalid"}});
 fireEvent.change(screen.getByLabelText("Password",{exact:true}),{target:{value:"incorrect"}});
 fireEvent.click(screen.getByRole("button",{name:/^Sign in$/}));
 expect(await screen.findByRole("status")).toHaveProperty("textContent","Sign in to continue");
 expect(fetcher).toHaveBeenNthCalledWith(2,"/api/v1/auth/login",expect.objectContaining({method:"POST"}));
});
test("customer workspace hides fleet navigation and shows empty results",async()=>{
 const fetcher=vi.fn((path:string)=>{
  if(path.endsWith("/refresh"))return response(200,{data:{access:"test-session",user:{role:"customer",name:"Demo Customer",email:"customer@demo.invalid"}}});
  if(path.includes("?"))return response(200,{data:{items:[],total:0}});
  return response(200,{data:[]});
 });
 vi.stubGlobal("fetch",fetcher);
 render(<Page/>);
 await screen.findByRole("heading",{name:"Customer tracking overview"});
 expect(screen.queryByRole("button",{name:/^Fleet$/})).toBeNull();
 expect(await screen.findByText("No shipments match your filters.")).toBeTruthy();
});
