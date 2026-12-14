import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import ExcelJS from "exceljs";

test("converte FLV pelo menu, revisa exclusões e baixa o TSV", async ({ page, isMobile }, testInfo) => {
  await page.goto("/");
  if (isMobile) await page.getByRole("button", {name: "Menu", exact: true}).click();
  await page.getByRole("link", {name: "Conversor FLV"}).click();
  await expect(page.getByRole("heading", {name: "Conversor FLV"})).toBeVisible();

  const input = [
    ["OK", "1234 ITEM TESTE", "1234", "Nota12Conferido12Diferença0", "121 palete11/12/20260 dias", "11/12/2026 11:56"],
    ["", "Estoque: 1 dias", "", "", "0%", "CONFERENTE TESTE"],
    ["Pendente", "2345 OUTRO ITEM", "—", "Nota2", "—", "—"],
    ["", "Estoque: -2 diasRUPTURA", "", "", "", ""],
  ].map(row => row.join("\t")).join("\n");

  const area = page.getByRole("textbox", {name: "Dados da conferência"});
  await area.fill(input);
  await page.getByRole("button", {name: "Converter", exact: true}).click();
  const tsv = page.getByRole("button", {name: "Baixar TSV (.tsv)"});
  await expect(tsv).toBeDisabled();
  await expect(page.getByText("2345 - OUTRO ITEM · Conferência pendente")).toBeVisible();
  await page.getByText("1234 - ITEM TESTE · OK", {exact: true}).click();
  await page.getByRole("textbox", {name: "Conferente", exact: true}).fill("CONFERENTE REVISADO");
  await page.getByRole("button", {name: "Formato antigo"}).click();
  await expect(page.getByRole("cell", {name: "CONFERENTE REVISADO"})).toBeVisible();
  await page.getByRole("checkbox", {name: /Revisei os avisos/}).check();
  const [download] = await Promise.all([page.waitForEvent("download"), tsv.click()]);
  const path = testInfo.outputPath("flv.tsv");
  await download.saveAs(path);
  const { readFile } = await import("node:fs/promises");
  expect(await readFile(path, "utf8")).toBe([
    ["1234 - ITEM TESTE", "1234", "12", "12", "0", "Qtd.", "Validade", "Venc.", "Vida Útil Recep.", "11/12/2026 11:56", "CONFERENTE REVISADO"],
    ["DIAS DE ESTOQUE: 1", "12", "11/12/2026", "0 dias", "0%", "", "", "", "", "", ""],
  ].map(row => row.join("\t")).join("\n"));
  const [excel] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", {name: "Baixar Excel (.xlsx)"}).click(),
  ]);
  const excelPath = testInfo.outputPath("flv.xlsx");
  await excel.saveAs(excelPath);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(excelPath);
  const sheet = workbook.worksheets[0];
  expect(sheet.getCell("A1").value).toBe("1234 - ITEM TESTE");
  expect(sheet.getCell("K1").value).toBe("CONFERENTE REVISADO");
  expect(sheet.columnCount).toBe(11);
  expect(sheet.rowCount).toBe(2);
  const violations = await new AxeBuilder({page}).include(".flv-converter")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.violations).toEqual([]);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({path: testInfo.outputPath("conversor-flv.png"), fullPage: true});
  await page.getByRole("button", {name: "Limpar", exact: true}).click();
  await expect(area).toHaveValue("");
  await expect(tsv).toHaveCount(0);
});

test("acessa o conversor por URL direta e preserva a rota da demo offline", async ({page, context}) => {
  const { readFile } = await import("node:fs/promises");
  const route = "/ferramentas/conversor-flv";
  for (const path of ["vercel.json", "homologacao/vercel.json"]) {
    const config = JSON.parse(await readFile(path, "utf8"));
    for (const source of [route, "/demo" + route]) {
      expect(config.rewrites).toContainEqual({source, destination: "/index.html"});
    }
  }
  await page.goto(route);
  await expect(page.getByRole("heading", {name: "Conversor FLV"})).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", {name: "Conversor FLV"})).toBeVisible();
  await page.goto("/demo" + route);
  await expect(page.getByRole("heading", {name: "Conversor FLV"})).toBeVisible();
  await expect.poll(() => page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration(location.href);
    return Boolean(registration?.active) && new URL(registration!.scope).pathname.replace(/\/$/, "") === "/demo";
  })).toBe(true);
  await page.reload();
  await expect(page.getByRole("heading", {name: "Conversor FLV"})).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.getByRole("heading", {name: "Conversor FLV"})).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});
