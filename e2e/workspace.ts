import type { Page } from "@playwright/test";

export async function openMenu(page: Page) {
  await page.locator("#workspace-navigation").waitFor({state:"attached"});
  const menu = page.getByRole("button", {name:"Menu", exact:true});
  if (await menu.isVisible() && (await menu.getAttribute("aria-expanded")) === "false") await menu.click();
}

export async function openWorkspace(page: Page, name: string) {
  await openMenu(page);
  if (["Inventários","Usuários","Lojas","Catálogo","Configurações"].includes(name)) {
    const group = page.locator(".management-nav");
    if (await group.getAttribute("open") === null) await group.locator("summary").click();
  }
  await page.getByRole("link", {name, exact:true}).click();
}
