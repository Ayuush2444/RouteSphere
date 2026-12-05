import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
const demo=readFileSync(".env","utf8").match(/^DEMO_PASSWORD=(.+)$/m)?.[1].trim();

test("dispatcher optimizes and opens a saved route",async({page})=>{
 await page.goto("/");
 await page.getByLabel("Email").fill("dispatcher1@demo.invalid");
 await page.getByLabel("Password",{exact:true}).fill(demo!);
 await page.getByRole("button",{name:"Sign in",exact:true}).click();
 await page.getByRole("button",{name:"Routes",exact:true}).click();
 await page.getByRole("button",{name:"Optimize route"}).click();
 const name="Demo route "+randomUUID().slice(0,8);
 await page.getByLabel("Route name").fill(name);
 await page.getByRole("button",{name:"Optimize and save"}).click();
 const saved=page.locator("details").filter({has:page.getByText(name,{exact:true})});
 await saved.getByText(name,{exact:true}).click();
 await expect(saved.getByRole("img",{name:"Schematic route path"})).toBeVisible();
 await expect(saved.getByText(/Feasible route/)).toBeVisible();
 await page.screenshot({path:"evidence/05_route_optimization/route.png",fullPage:true});
});
