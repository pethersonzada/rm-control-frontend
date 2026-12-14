import {validateWorkbookArchive} from "./archive";

export type Input = { format: string; rows: string[][] };

export function fromHtml(html: string): Input | undefined {
  if(html.length>5_000_000)throw new Error("Limite de 5 MB de texto FLV.");
  const template = document.createElement("template");
  template.innerHTML = html;
  const table = template.content.querySelector("table");
  if (!table) return;
  if(table.rows.length>10000)throw new Error("Limite de 10.000 linhas FLV.");
  const rows: string[][] = [];
  for (const [index, row] of [...table.rows].entries()) {
    const cells = rows[index] ?? (rows[index] = []);
    let column = 0;
    for (const cell of row.cells) {
      while (cells[column] !== undefined) column++;
      const copy = cell.cloneNode(true) as HTMLTableCellElement;
      copy.querySelectorAll("script,style,template,iframe,object").forEach(element => element.remove());
      cells[column] = copy.textContent ?? "";
      const width = cell.colSpan;
      if(column+width>11)throw new Error("Limite de 11 colunas FLV.");
      const height = Math.min(cell.rowSpan || table.rows.length - index, table.rows.length - index);
      for (let y = 0; y < height; y++) {
        const target = rows[index + y] ?? (rows[index + y] = []);
        for (let x = 0; x < width; x++) {
          if (x || y) target[column + x] = "";
        }
      }
      column += width;
    }
  }
  return { format: "Tabela HTML", rows: rows.map(row => Array.from(row, cell => cell ?? "")) };
}

function tabularText(text: string, delimiter = "\t") {
  const rows: string[][] = [[]];
  let field = "";
  let quoted = false;
  const endField = () => {
    if(rows[rows.length-1].length>=11)throw new Error("Limite de 11 colunas FLV.");
    rows[rows.length - 1].push(field);
    field = "";
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') { field += char; i++; }
      else if (quoted || !field) quoted = !quoted;
      else field += char;
    } else if (!quoted && char === delimiter) {
      endField();
    } else if (!quoted && char === "\n") {
      endField();
      if(rows.length>=10001)throw new Error("Limite de 10.000 linhas FLV.");
      rows.push([]);
    } else {
      field += char;
    }
  }
  if (quoted && delimiter !== "\t") throw new Error("CSV com aspas não fechadas.");
  endField();
  return rows;
}

function csvInput(text: string): Input | undefined {
  // Require a recognizable FLV product row, not merely commas in decimal values.
  for (const delimiter of [";", ","]) {
    if (!text.includes(delimiter)) continue;
    let rows: string[][];
    try { rows = tabularText(text, delimiter); } catch { continue; }
    const recognized = rows.some(row => {
      // The amount field anchors the six-column format, avoiding false positives
      // when plain text contains unquoted Brazilian decimal commas.
      const modern = row.length === 6 && /^\d+\s+\S/.test(row[1].trim()) && /^Nota\s*[+-]?\d/i.test(row[3].trim());
      const legacy = row.length === 11 && /^\d+\s*-\s*\S/.test(row[0].trim()) &&
        (row[5].trim() === "Qtd." || row[6].trim() === "Validade");
      return modern || legacy;
    });
    if (recognized) return { format: "CSV", rows };
  }
}

export function fromCsv(text: string): Input {
  if(text.length>5_000_000)throw new Error("Limite de 5 MB de texto FLV.");
  const normalized = text.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  const parsed = csvInput(normalized);
  if (!parsed) throw new Error("CSV FLV não reconhecido.");
  return parsed;
}

export function fromText(text: string): Input {
  if(text.length>5_000_000||text.split("\n",10002).length>10001)throw new Error("Limite de 5 MB ou 10.000 linhas FLV.");
  const normalized = text.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  if (/<table(?:\s|>)/i.test(normalized)) {
    const html = fromHtml(normalized);
    if (html) return html;
  }
  if (normalized.includes("\t")) return { format: "Tabulado (TSV)", rows: tabularText(normalized) };
  const csv = csvInput(normalized);
  if (csv) return csv;
  if (normalized.includes("|")) {
    const lines = normalized.split("\n").map(line => line.trim());
    const wrapped = lines.find(Boolean)?.startsWith("|");
    const rows = lines.map(line => (wrapped ? line.replace(/^\||\|$/g, "") : line).split("|").map(cell => cell.trim()));
    const separator = (row: string[]) => row.every(cell => /^:?-{3,}:?$/.test(cell));
    return { format: rows.some(separator) ? "Markdown" : "Texto delimitado", rows: rows.filter(row => !separator(row)) };
  }
  const rows = normalized.split("\n").map(line => {
    const clean = line.trim();
    const continuation = /^(Estoque\s*:\s*-?\d+\s*dias?(?:\s*RUPTURA)?)(?: {2,}(.*))?$/i.exec(clean);
    if (!continuation) return clean.split(/ {2,}/);
    const details = continuation[2] ?? "";
    const life = /^(N\/D|\d+(?:[,.]\d+)?%)(?: {2,}(.*))?$/.exec(details);
    return ["", continuation[1], "", "", life?.[1] ?? "", life ? life[2] ?? "" : details];
  });
  return { format: "Texto simples", rows };
}

export async function fromWorkbook(file: File): Promise<Input> {
  const { default: ExcelJS } = await import("exceljs");
  const data=await file.arrayBuffer();
  await validateWorkbookArchive(data);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(data);
  const sheet = workbook.worksheets[0];
  if (!sheet || workbook.worksheets.length !== 1 || sheet.columnCount > 11 || sheet.rowCount > 10000) {
    throw new Error("Use uma planilha FLV com uma aba, até 11 colunas e até 10.000 linhas.");
  }
  const rows: string[][] = [];
  sheet.eachRow({ includeEmpty: true }, row => {
    rows.push(Array.from({length: sheet.columnCount}, (_, index) => {
      const cell = row.getCell(index + 1);
      if (cell.isMerged && cell.master.address !== cell.address) return "";
      if (cell.formula) return "";
      const value = cell.value;
      const old = sheet.columnCount > 6;
      const first = String(row.getCell(1).value ?? "");
      const second = String(row.getCell(2).value ?? "");
      if (typeof value === "number" && cell.numFmt?.includes("%")) {
        return `${Number((value * 100).toPrecision(15))}%`;
      }
      const time = old ? index === 9 : index === 5 && !/^Estoque/i.test(second);
      const date = old && ((/^DIAS DE ESTOQUE/i.test(first) && (index === 2 || index === 6)) ||
        (!first && index === 6 && !row.getCell(6).isMerged));
      if (value instanceof Date || ((time || date) && typeof value === "number")) {
        const instant = value instanceof Date ? value :
          new Date(Math.round((value - (workbook.properties.date1904 ? 24107 : 25569)) * 86400000));
        const [year, month, day] = instant.toISOString().slice(0, 10).split("-");
        return `${day}/${month}/${year}${time ? " " + instant.toISOString().slice(11, 16) : ""}`;
      }
      if (typeof value === "string" || typeof value === "number") return String(value);
      if (value && typeof value === "object" && "richText" in value) return value.richText.map(part => part.text).join("");
      return "";
    }));
  });
  return { format: "Excel (.xlsx)", rows };
}
