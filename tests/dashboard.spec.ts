import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
const demo=readFileSync(".env","utf8").match(/^DEMO_PASSWORD=(.+)$/m)?.[1].trim();
if(!demo)throw new Error("Set DEMO_PASSWORD through setup");
const views=[
 ["dispatcher","Dispatch overview"],["driver","Driver overview"],["warehouse","Warehouse overview"],
 ["customer","Customer tracking overview"],["admin","Fleet administration overview"]
];
for(const [role,heading] of views){
 test(role+" can sign in and view actual shipments",async({page})=>{
  await page.goto("/");
  await page.getByLabel("Email").fill(role+"1@demo.invalid");
  await page.getByLabel("Password",{exact:true}).fill(demo);
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await expect(page.getByRole("heading",{name:heading})).toBeVisible();
  await expect(page.locator("tbody tr").first()).toBeVisible();
  if(role==="dispatcher"){
   await expect(page.getByRole("group",{name:/schematic map/})).toBeVisible();
   await expect(page.getByRole("button",{name:"RS-001",exact:true})).toBeVisible();
  }
  await page.screenshot({path:"evidence/01_frontend/screenshots/"+role+".png",fullPage:true});
  if(role==="customer"||role==="driver"){
   await page.getByRole("textbox",{name:"Search shipments"}).fill("RS-1001");
   await page.getByRole("button",{name:"RS-1001",exact:true}).click();
   await expect(page.getByRole("dialog",{name:"RS-1001"})).toBeVisible();
   if(role==="driver"){
    await page.getByRole("button",{name:"Simulate GPS"}).click();
    await expect(page.getByRole("dialog").getByRole("status")).toContainText("Simulate GPS");
   }
   await expect(page.getByRole("heading",{name:"Timeline"})).toBeVisible();
   await page.screenshot({path:"evidence/01_frontend/screenshots/"+role+"-shipment.png",fullPage:true});
  }
  if(role==="warehouse"){
   await page.getByRole("button",{name:"Inventory",exact:true}).click();
   await expect(page.getByRole("heading",{name:"On-hand inventory"})).toBeVisible();
   await page.screenshot({path:"evidence/01_frontend/screenshots/warehouse-inventory.png",fullPage:true});
  }
  if(role==="admin"){
   for(const [nav,section] of [["Fleet","Vehicles"],["Maintenance","Maintenance schedule"],["Accounts","Accounts"]]){
    await page.getByRole("button",{name:nav,exact:true}).click();
    await expect(page.getByRole("heading",{name:section,exact:true}).last()).toBeVisible();
    await expect(page.locator("tbody tr").first()).toBeVisible();
    await page.screenshot({path:"evidence/01_frontend/screenshots/admin-"+nav.toLowerCase()+".png",fullPage:true});
   }
  }
  if(role==="dispatcher"){
   await page.setViewportSize({width:780,height:1000});
   await page.screenshot({path:"evidence/01_frontend/responsive_screenshots/tablet.png",fullPage:true});
   await page.setViewportSize({width:390,height:844});
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
   await page.screenshot({path:"evidence/01_frontend/responsive_screenshots/mobile.png",fullPage:true});
   await page.setViewportSize({width:1440,height:1000});
   await page.goto("/api/docs/");
   await expect(page.getByRole("heading",{name:/RouteSphere API/})).toBeVisible();
   await page.screenshot({path:"evidence/13_api_documentation/swagger.png"});
  }
 });
}
