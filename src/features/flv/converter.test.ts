import { describe, expect, it } from "vitest";
import { Workbook } from "exceljs";
import { fromCsv, fromHtml, fromText, fromWorkbook } from "./input";
import { decimal, parseRows } from "./parse";
import { validate } from "./validate";
import { legacyRows, toHtml, toTsv, workbookBytes } from "./export";

const newRows = [
  ["Sobra 0,4", "1234 PRODUTO TESTE KG", "1,23E+12", "Nota216Conferido216,4Diferença+0,4", "216,41 palete11/12/20260 diasvida útil N/D", "11/12/2026 11:56"],
  ["", "Estoque: 1 diasRUPTURA", "", "", "", "CONFERENTE TESTE"],
];
const oldRows = [
  ["1234 - PRODUTO TESTE KG", "1,23E+12", "216", "216.4", ".4", "Qtd.", "Validade", "Venc.", "Vida Útil Recep.", "11/12/2026 11:56", "CONFERENTE TESTE"],
  ["DIAS DE ESTOQUE: 1", "216.4", "11/12/2026", "0 dias", "N/D", "", "", "", "", "", ""],
  ["RUPTURA", "", "", "", "", "", "", "", "", "", ""],
];

describe("Conversor FLV", () => {
  it.each([
    [toTsv(newRows), "Tabulado (TSV)"],
    [newRows.map(row => row.join(" | ")).join("\n"), "Texto delimitado"],
    [newRows.map(row => row.join("  ")).join("\n").replace(/^ +/gm, ""), "Texto simples"],
    [toHtml(newRows, "compact"), "Tabela HTML"],
  ])("lê dados copiados no formato %s", (text, format) => {
    const input = fromText(text);
    expect(input.format).toBe(format);
    expect(legacyRows(parseRows(input.rows).products, "compact")).toEqual(oldRows);
  });

  it.each([",", ";"])("lê CSV com separador %s e preserva decimais e aspas", delimiter => {
    const encode = (rows: string[][]) => rows.map(row => row.map(cell => `"${cell.replaceAll('"', '""')}"`).join(delimiter)).join("\r\n");
    const csv = "\ufeff" + encode(newRows);
    expect(fromCsv(csv)).toEqual({format: "CSV", rows: newRows});
    expect(fromText(csv).format).toBe("CSV");
    expect(legacyRows(parseRows(fromCsv(csv).rows).products, "compact")).toEqual(oldRows);
    expect(legacyRows(parseRows(fromCsv(encode(oldRows)).rows).products, "compact")).toEqual(oldRows);
  });

  it("recusa CSV sem estrutura FLV reconhecível", () => {
    expect(() => fromCsv("nome,valor\nTeste,12")).toThrow("CSV FLV não reconhecido.");
    expect(() => fromCsv(newRows.map(row => row.join(" | ")).join("\n"))).toThrow("CSV FLV não reconhecido.");
    expect(() => fromCsv(newRows.map(row => row.join("  ")).join("\n"))).toThrow("CSV FLV não reconhecido.");
  });

  it("reproduz exatamente o modelo antigo em TSV e Markdown", () => {
    const lines = oldRows.map(row => `| ${row.join(" | ")} |`);
    lines.splice(1, 0, `| ${Array(11).fill("---").join(" | ")} |`);
    const result = parseRows(fromText(lines.join("\n")).rows);
    expect(result.issues).toEqual([]);
    expect(legacyRows(result.products, result.layout)).toEqual(oldRows);
    expect(toTsv(oldRows)).toBe(oldRows.map(row => row.join("\t")).join("\n"));
  });

  it("preserva composição, estoque negativo e vida útil zero; separa falta de pendência", () => {
    const rows = [
      ["OK", "0001 TESTE", "0002", "Nota300Conferido300 (25 × 12)Diferença0", "3001 palete11/12/20260 dias", "11/12/2026 11:56"],
      ["", "Estoque: -3 dias", "", "", "0%", "PESSOA TESTE"],
      ["Falta 9", "1235 TESTE 2", "1235", "Nota1.250Conferido1.241Diferença-9", "1.2411 palete11/12/20260 dias", "11/12/2026 11:56"],
      ["", "Estoque: 0 dias", "", "", "", "PESSOA TESTE"],
      ["Pendente", "1236 TESTE 3", "—", "Nota12", "—", "—"],
      ["", "Estoque: -45 diasRUPTURA"],
    ];
    const { products } = parseRows(rows);
    expect(products[0]).toMatchObject({packaging: "(25 × 12)", stock: "-3", life: "0%", code: "0002", pallets: "1", rupture: false});
    expect(products[1]).toMatchObject({status: "Falta", invoice: "1250", checked: "1241", difference: "-9", life: ""});
    expect(products[2]).toMatchObject({status: "Pendente", stock: "-45", checked: "", timestamp: "", code: "", rupture: true});
    expect(legacyRows(products, "compact")).toHaveLength(4);
    expect(decimal("+0,0000000000000000004", true)).toBe(".0000000000000000004");
    expect(decimal("-8,5", true)).toBe("-8.5");
    expect(decimal("1\u00a0250".replace("\u00a0", " "))).toBe("1250");
  });

  it("sinaliza quantidade ambígua e linhas sem identificação", () => {
    const result = parseRows([
      [...newRows[0].slice(0, 4), "2171 palete11/12/20260 dias", newRows[0][5]],
      newRows[1], ["linha perdida"],
    ]);
    expect(result.issues).toEqual(["Linha 3: estrutura de produto não reconhecida."]);
    expect(validate(result.products[0])).toContain("Quantidade da validade ambígua. Confira na origem.");
    expect(legacyRows(result.products, "compact")).toEqual([]);
  });

  it("interpreta HTML mesclado e não lê scripts", () => {
    const html = '<table><tr><td rowspan="2">OK</td><td>0001 TESTE<script>excluir</script></td><td rowspan="2">123</td></tr><tr><td>Estoque: 1 dias</td></tr></table>';
    expect(fromHtml(html)?.rows).toEqual([["OK", "0001 TESTE", "123"], ["", "Estoque: 1 dias", ""]]);
  });

  it.each(["compact", "merged"] as const)("exporta XLSX com 11 colunas e reimporta %s", async layout => {
    const rows = legacyRows(parseRows(newRows).products, layout);
    const bytes = await workbookBytes(rows, layout);
    const workbook = new Workbook();
    await workbook.xlsx.load(bytes);
    expect(workbook.worksheets[0].rowCount).toBe(3);
    expect(workbook.worksheets[0].columnCount).toBe(11);
    expect(workbook.worksheets[0].getCell("B3").isMerged).toBe(layout === "merged");
    const input = await fromWorkbook({arrayBuffer: async () => bytes} as File);
    const result = parseRows(input.rows);
    expect(legacyRows(result.products, result.layout)).toEqual(rows);
    expect(legacyRows(parseRows(fromHtml(toHtml(rows, layout))!.rows).products, layout)).toEqual(rows);
  });

  it("reproduz registros adicionais de validade do modelo antigo mesclado", async () => {
    const converted = parseRows(newRows);
    const rows = legacyRows(converted.products, "merged");
    const additional = ["", "", "", "", "", "10", "13/12/2026", "2 dias", "100%", "", ""];
    rows.splice(2, 0, additional);
    const workbook = await workbookBytes(rows, "merged");
    const parsed = parseRows((await fromWorkbook({arrayBuffer: async () => workbook} as File)).rows);
    expect(parsed.issues).toEqual([]);
    expect(parsed.products[0].additionalValidity).toEqual([{quantity: "10", expiry: "13/12/2026", remaining: "2 dias", life: "100%"}]);
    expect(legacyRows(parsed.products, parsed.layout)).toEqual(rows);
  });

  it("neutraliza texto semelhante a fórmula e preserva números negativos", async () => {
    const rows = [["=1+1", "-8.5", "@teste", '<img src=x>']];
    expect(toTsv(rows)).toBe("'=1+1\t-8.5\t'@teste\t<img src=x>");
    expect(toHtml(rows, "compact")).toContain("&lt;img src=x&gt;");
    const workbook = new Workbook();
    await workbook.xlsx.load(await workbookBytes(rows, "compact"));
    expect(workbook.worksheets[0].getCell("A1").value).toBe("'=1+1");
  });
});

it("recusa ZIP bomb, dimensão esparsa e caminhos perigosos antes de ExcelJS",async()=>{
  const {default:JSZip}=await import("jszip");
  const valid=await workbookBytes([["QA"]],"compact");
  const large=await JSZip.loadAsync(valid);
  large.file("xl/extra.xml","A".repeat(2_000_000));
  const bomb=await large.generateAsync({type:"arraybuffer",compression:"DEFLATE"});
  await expect(fromWorkbook({arrayBuffer:async()=>bomb} as File)).rejects.toThrow();
  const sparse=await JSZip.loadAsync(valid);
  const name="xl/worksheets/sheet1.xml";
  const sheet=await sparse.file(name)!.async("string");
  sparse.file(name,sheet.replace('r="A1"','r="A1000000"'));
  const bad=await sparse.generateAsync({type:"arraybuffer"});
  await expect(fromWorkbook({arrayBuffer:async()=>bad} as File)).rejects.toThrow();
  const traversal=await JSZip.loadAsync(valid);
  traversal.file("../unsafe.xml","QA");
  const outside=await traversal.generateAsync({type:"arraybuffer"});
  await expect(fromWorkbook({arrayBuffer:async()=>outside} as File)).rejects.toThrow();
});

it("não cria novas células TSV a partir de controles de texto",()=>{
  expect(toTsv([["\t=1+1","a\nb","-2"]])).toBe("' =1+1\ta b\t-2");
});
