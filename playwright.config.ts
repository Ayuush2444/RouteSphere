import {defineConfig} from "@playwright/test";
export default defineConfig({
 testDir:"./tests",
 fullyParallel:false,
 workers:1,
 use:{baseURL:"http://localhost:4300",channel:"msedge",viewport:{width:1440,height:1000}},
 outputDir:"data/playwright",
 reporter:[["list"],["json",{outputFile:"evidence/12_testing/browser.json"}]],
});
