import { openWorkspace } from "../e2e/workspace";
import { expect, test } from "@playwright/test";

test("oferece demo offline no portal autenticado com navegação separada", async ({page, context}) => {
  await page.goto("/");
  await expect(page.getByRole("heading",{name:"Entrar",exact:true})).toBeVisible();
  await page.getByRole("link",{name:"Abrir demonstração"}).click();
  await expect(page).toHaveURL(/\/demo\/chamados$/);
  await expect(page.getByRole("heading",{name:"Chamados",exact:true})).toBeVisible();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await page.reload();
  await openWorkspace(page,"Indicadores");
  await page.getByRole("link",{name:/Sem valor/}).click();
  await expect(page.getByText("7 chamado(s) nesta página.")).toBeVisible();
  await expect(page.getByRole("region",{name:"Fila prioritária"}).getByRole("row")).toHaveCount(8);
  await page.getByRole("link",{name:"Ver lista completa"}).click();
  await expect(page).toHaveURL(/\/demo\/chamados\?fila=missing$/);
  await openWorkspace(page,"Novo chamado");
  await expect(page.getByRole("heading",{name:"Dados da nota e carga",exact:true})).toBeVisible();
  await context.setOffline(false);
  await page.goto("/");
  await expect(page.getByRole("heading",{name:"Entrar",exact:true})).toBeVisible();
});
