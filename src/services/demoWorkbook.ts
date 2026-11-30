import ExcelJS from "exceljs";
import { statuses, type Occurrence, type Preview, type SupplierCheck } from "../domain/types";
import { demoStores, readDemoTickets } from "./demo";

const headings = ["DATA RECEBIMENTO", "LOJA", "PLU", "N° CHAMADO", "TIPO DA DIVERGENCIA", "QTD DIVERGENTE",
  "VALOR DA DIVERGENCIA", "VOLUME", "DESCRICAO PRODUTO", "SITUACAO DO CHAMADO"] as const;
const mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const normalize = (value: string) => value.trim().normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase();
const number = (value: string) => /^[+-]?\d+(?:[.,]\d{1,8})?$/.test(value) ? value.replace(",", ".") : null;

async function exportRows(name: string, headers: readonly string[], rows: (string | null)[][]) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(name);
  sheet.addRow([...headers]);
  for (const row of rows) sheet.addRow(row);
  return new Blob([await book.xlsx.writeBuffer()], {type: mime});
}

export function exportTickets(records: Occurrence[]) {
  return exportRows("Chamados", headings, records.flatMap(row => row.items.map(item => [
    row.received_at ?? null, row.destination, item.code, row.external_code || row.code, row.reason,
    item.quantity, item.total, item.package, item.description, row.status,
  ])));
}

export function exportChecks(records: SupplierCheck[]) {
  return exportRows("Fornecedores", ["Loja", "Fornecedor", "Conferente", "Horário", "Referência", "Situação"],
    records.map(row => [row.store,row.supplier_name,row.checker,row.checked_at,row.reference,row.active?"Conferido":"Cancelado"]));
}

function dateValue(value: ExcelJS.CellValue, text: string) {
  if (value instanceof Date) text = value.toISOString().slice(0,10).split("-").reverse().join("/");
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!match) return null;
  const parsed = new Date(match[3] + "-" + match[2] + "-" + match[1] + "T00:00:00Z");
  return !isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === match.slice(1).reverse().join("-") ? text : null;
}

export async function previewTickets(file: File, sheetName: string, partial: boolean, mapping: Record<string,string> = {}): Promise<Preview> {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await file.arrayBuffer()).catch(() => {throw new Error("Não foi possível ler o XLSX.");});
  const sheet = sheetName ? book.getWorksheet(sheetName) : book.worksheets[0];
  if (!sheet) throw new Error("A aba indicada não existe.");
  const headers = new Map<string, number>();
  const duplicates = new Set<string>();
  sheet.getRow(1).eachCell((cell, column) => {
    const title = normalize(cell.text);
    if (headers.has(title)) duplicates.add(title);
    headers.set(title, column);
  });
  const positions = headings.map(key => {
    const title = normalize(mapping[key] || key);
    if (duplicates.has(title)) throw new Error("Cabeçalho repetido: " + title);
    return headers.get(title);
  });
  if (positions.slice(0,6).some(column => !column)) {
    throw new Error("Mapeie as colunas de data, loja, PLU, chamado, divergência e quantidade.");
  }
  const current = readDemoTickets();
  const grouped = new Map<string, Occurrence>();
  const warnings: string[] = [];
  let rows = 0;
  let invalid = 0;
  let missing = 0;
  sheet.eachRow((row, index) => {
    if (index === 1) return;
    rows++;
    const [day, store, plu, code, reason, qty, value, pack, description, originalStatus] = positions.map(column => column ? row.getCell(column).text.trim() : "");
    const received_at = day ? dateValue(row.getCell(positions[0]!).value, day) : null;
    const quantity = number(qty);
    const total = number(value);
    const status = normalize(originalStatus) || "PENDENTE";
    if (!demoStores.some(option => option.code === store) || !/^\d{1,40}$/.test(code) || !/^\d{1,40}$/.test(plu) ||
      !["FALTA","SOBRA","AVARIA"].includes(normalize(reason)) || quantity === null ||
      (value && total === null) || (day && received_at === null) || !statuses.includes(status)) {
      invalid++;
      if (warnings.length < 10) warnings.push(`Linha ${index}: revise loja, chamado, PLU, divergência, data, status e valores.`);
      return;
    }
    const key = store + "/" + code;
    const existing = grouped.get(key);
    if (existing && (existing.status !== status || existing.reason !== normalize(reason) || existing.received_at !== received_at)) {
      invalid++;
      if (warnings.length < 10) warnings.push(`Linha ${index}: dados diferentes para o mesmo chamado.`);
      return;
    }
    if (total === null) missing++;
    const item = {code:plu, description, quantity, total, package:pack};
    if (existing) existing.items.push(item);
    else grouped.set(key, {code, destination:store, received_at, reason:normalize(reason), status, origin:"", load:"", items:[item]});
  });
  const comparison = {new:0, updated:0, unchanged:0, conflicts:0};
  const records: Occurrence[] = [];
  const classifications: NonNullable<Preview["classifications"]> = [];
  for (const row of grouped.values()) {
    const previous = current.find(value => value.code === row.code && value.destination === row.destination);
    const unchanged = previous?.received_at === row.received_at && previous?.reason === row.reason &&
      previous?.status === row.status && JSON.stringify(previous?.items) === JSON.stringify(row.items);
    const state = unchanged ? "unchanged" : previous?.revision ? "conflicts" : previous ? "updated" : "new";
    comparison[state]++;
    classifications.push({code:row.code, destination:row.destination, state});
    records.push({...previous, ...row, expected_snapshot:previous ? JSON.stringify(previous) : "absent"});
  }
  if (comparison.conflicts) warnings.push("Um chamado criado no RM já usa este número. Corrija a planilha antes de confirmar.");
  return {records, warnings, comparison, classifications, sheet:sheet.name,
    blocked: Boolean(comparison.conflicts || invalid && !partial),
    counts:{rows, invalid_rows:invalid, rows_without_value:missing, omitted_rows:partial ? invalid : 0}};
}
