import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createRequire } from "node:module";
const ExcelJS: typeof import("exceljs") = createRequire(import.meta.url)("exceljs/dist/exceljs.min.js");
import {openMenu, openWorkspace} from "./workspace";

test("importa cenários, filtra, exporta, concilia e restaura dados somente no navegador", async ({page, context, browser}) => {
  const outgoing: string[] = [];
  page.on("request", request => {
    if (["xhr", "fetch"].includes(request.resourceType()) || request.method() !== "GET") outgoing.push(request.url());
  });
  expect(await context.cookies()).toHaveLength(0);
  expect((await page.goto("/"))?.status()).toBe(200);
  await expect(page.getByRole("heading", {name:"Chamados",exact:true})).toBeVisible();
  await openWorkspace(page,"Importar planilha");
  await expect(page.locator('input[type="file"],textarea')).toHaveCount(0);
  for (const scenario of ["list","details","history"]) {
    await page.getByLabel("Cenário de importação").selectOption(scenario);
    await page.getByRole("button", {name:"Analisar dados"}).click();
    await page.getByRole("button", {name:"Confirmar importação"}).click();
    await expect(page.getByText("1 chamado(s) salvo(s).")).toBeVisible();
  }
  await openWorkspace(page,"Chamados");
  await page.reload();
  await expect(page.getByRole("button", {name:"90001"})).toBeVisible();
  await expect(page.getByRole("button", {name:"90002"})).toBeVisible();
  await page.getByRole("textbox", {name:"Pesquisar"}).fill("100001");
  await expect(page.getByRole("button", {name:"90002"})).toHaveCount(0);
  await page.getByRole("button", {name:"90001"}).click();
  await expect(page.getByRole("dialog").getByText(/R\$ 20,10/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", {name:"90001"})).toBeFocused();
  await page.getByText("Exportações complementares",{exact:true}).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", {name:"Exportar CSV"}).click(),
  ]);
  const contents = await readFile((await download.path())!, "utf8");
  expect(contents).toContain("90001");
  expect(contents).not.toContain("90002");
  await page.getByRole("button",{name:"Limpar filtros"}).click();
  await expect(page.getByRole("textbox",{name:"Pesquisar"})).toHaveValue("");
  await expect(page.getByRole("button",{name:"90002"})).toBeVisible();
  await openWorkspace(page,"Inventários");
  await page.getByRole("button", {name:"Cruzar chamados pendentes"}).click();
  await expect(page.getByText(/90002 · SOBRA/)).toBeVisible();
  const inventoryDownload=page.waitForEvent("download");
  await page.getByRole("button",{name:"Exportar conferência XLSX"}).click();
  const inventoryPath=await(await inventoryDownload).path();
  expect((await readFile(inventoryPath!)).subarray(0,4).toString("hex")).toBe("504b0304");
  const isolated = await browser.newPage();
  await isolated.goto(new URL("/chamados", page.url()).href);
  await expect(isolated.getByText("40 chamado(s) nesta página.")).toBeVisible();
  await expect(isolated.getByRole("button",{name:"90001"})).toHaveCount(0);
  await isolated.close();
  await openMenu(page);
  await page.getByRole("button", {name:"Restaurar demonstração"}).click();
  await openWorkspace(page,"Chamados");
  await expect(page.getByText("40 chamado(s) nesta página.")).toBeVisible();
  expect(outgoing).toEqual([]);
});

test("usa gestão, chamados e XLSX sem rede após a primeira visita", async ({page, context}) => {
  await page.goto("/");
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading",{name:"Chamados",exact:true})).toBeVisible();
  await openWorkspace(page,"Indicadores");
  await page.getByRole("link",{name:/Sem valor/}).click();
  await expect(page.getByText("7 chamado(s) nesta página.")).toBeVisible();

  await openWorkspace(page,"Novo chamado");
  await page.getByLabel("Data de recebimento").fill("2026-11-30");
  await page.getByLabel("Tipo de divergência").selectOption("FALTA");
  await page.reload();
  await expect(page.getByLabel("Data de recebimento")).toHaveValue("2026-11-30");

  await page.getByLabel("PLU",{exact:true}).fill("701");
  await page.getByLabel("PLU",{exact:true}).press("Enter");
  await expect(page.getByLabel("Descrição",{exact:true})).toHaveValue("Produto sintético 1");
  await page.getByLabel("Quantidade divergente").fill("2");


  await expect(page.getByText(/Sem valor informado/)).toBeVisible();
  await page.getByRole("button",{name:"Salvar chamado"}).click();
  await expect(page.getByRole("heading",{name:"Chamado registrado"})).toBeVisible();
  const code = (await page.getByText(/Chamado RM [0-9]+/).innerText()).replace("Chamado ","");
  await page.getByRole("button",{name:"Voltar aos chamados"}).click();
  await page.getByRole("button",{name:code,exact:true}).click();
  await page.getByLabel("Novo status").selectOption("EM ANALISE");
  await page.getByRole("button",{name:"Salvar status"}).click();
  await expect(page.getByText("Status alterado",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Editar chamado"}).click();

  await page.getByLabel("Quantidade divergente").fill("3");


  await page.getByRole("button",{name:"Salvar alterações"}).click();
  await expect(page.getByRole("heading",{name:"Chamado atualizado"})).toBeVisible();
  await page.getByRole("button",{name:"Voltar aos chamados"}).click();
  const download = page.waitForEvent("download");
  await page.getByText("Exportações complementares",{exact:true}).click();
  await page.getByRole("button",{name:"Gerar planilha Excel"}).click();
  expect((await readFile((await (await download).path())!)).subarray(0,4).toString("hex")).toBe("504b0304");

  await openWorkspace(page,"Fornecedores conferidos");
  await page.getByLabel("Fornecedor",{exact:true}).fill("Fornecedor sintético novo");
  await page.getByLabel("Conferente",{exact:true}).fill("Pessoa de teste");
  await page.getByRole("button",{name:"Registrar conferência"}).click();
  const row = page.getByRole("row").filter({hasText:"Fornecedor sintético novo"});
  await row.getByRole("button",{name:/Corrigir/}).click();
  await page.getByLabel("Conferente",{exact:true}).fill("Pessoa revisora de teste");
  await page.getByLabel("Motivo da alteração").fill("Correção sintética");
  await page.getByRole("button",{name:"Salvar alteração"}).click();
  await expect(row).toContainText("Pessoa revisora de teste");

  await openWorkspace(page,"Importar planilha");
  await page.getByLabel("Origem dos dados").selectOption("workbook");
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Exemplo");
  sheet.addRow(["DATA RECEBIMENTO","LOJA","PLU","N° CHAMADO","TIPO DA DIVERGENCIA","QTD DIVERGENTE"]);
  sheet.addRow(["30/11/2026",11,701,88001,"FALTA",2]);
  await page.locator("input[type=file]").setInputFiles({
    name:"sintetica.xlsx", mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer:Buffer.from(await book.xlsx.writeBuffer()),
  });

  await page.getByRole("button",{name:"Analisar dados"}).click();
  await page.getByLabel("Revisei a prévia e autorizo a gravação").check();
  await page.getByRole("button",{name:"Confirmar importação"}).click();
  await expect(page.getByText("1 chamado(s) salvo(s).")).toBeVisible();

  await openWorkspace(page,"Usuários");
  await expect(page.getByText("conferente@example.invalid",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Definir permissões"}).click();
  await page.getByLabel("Perfil").selectOption("importer");
  await page.getByLabel("Loja Ipê Azul",{exact:true}).check();
  await page.getByRole("button",{name:"Salvar permissões"}).click();
  await expect(page.getByText("Nenhuma solicitação pendente.")).toBeVisible();
});

test("mantém navegação por teclado e largura da tela", async ({page}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", {name:"Chamados",exact:true})).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", {name:"Ir para o conteúdo"})).toBeFocused();
  await openWorkspace(page,"Indicadores");
  await expect(page.getByRole("heading", {name:"Financeiro"})).toBeVisible();
  const analysis = await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
  expect(analysis.violations).toEqual([]);
  await openWorkspace(page,"Importar planilha");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});
