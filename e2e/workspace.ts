import type { Page } from "@playwright/test";

export async function openMenu(page: Page) {
  await page.locator("#workspace-navigation").waitFor({state:"attached"});
  const menu = page.getByRole("button", {name:"Menu", exact:true});
  if (await menu.isVisible() && (await menu.getAttribute("aria-expanded")) === "false") await menu.click();
}

export async function openWorkspace(page: Page, name: string) {
  await openMenu(page);
  const primary=page.getByRole("navigation",{name:"Navegação principal"});
  if (name==="Chamados") {await primary.getByRole("link",{name:"Operação / Chamados",exact:true}).click();return;}
  if (["Inventários","Indicadores","Recebimento diário","Fornecedores conferidos","Importar planilha","Novo chamado"].includes(name)) {
    await primary.getByRole("link",{name:"Operação / Chamados",exact:true}).click();
    if(name==="Importar planilha"||name==="Novo chamado") {
      await page.getByRole("link",{name:"+ Novo chamado / Importar",exact:true}).click();
      if(name==="Novo chamado") await page.getByRole("link",{name:"Novo chamado",exact:true}).click();
    } else await page.getByRole("link",{name,exact:true}).click();
    return;
  }
  if (["Usuários","Lojas","Catálogo","Configurações"].includes(name)) {
    await primary.getByRole("link",{name:"Configurações / Modelos",exact:true}).click();
    await page.getByRole("link",{name,exact:true}).click();return;
  }
  await primary.getByRole("link",{name,exact:true}).click();
}
