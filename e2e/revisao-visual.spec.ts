import {test,expect} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
for(const [width,height] of [[1366,768],[390,844]])test("Conferência responsiva "+width,async({page},testInfo)=>{
 await page.setViewportSize({width,height});
 await page.emulateMedia({reducedMotion:"reduce"});
 await page.goto("/");
 await expect(page.getByRole("heading",{name:"Visão geral",exact:true})).toBeVisible();
 await expect(page.locator(".dashboard-operation")).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 await expect(page.locator(".dashboard-finance .recharts-surface").first()).toBeVisible();
 await expect(page.locator(".dashboard-finance .skeleton")).toHaveCount(0);
 await page.screenshot({path:testInfo.outputPath("visao-geral.png"),fullPage:true,animations:"disabled"});
 const a=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
 expect(a.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
 await page.getByRole("link",{name:"Chamados",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Chamados",exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 await page.screenshot({path:testInfo.outputPath("chamados.png"),fullPage:true,animations:"disabled"});
});