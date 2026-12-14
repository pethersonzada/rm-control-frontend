import { headings } from "./model";
import type { Layout, Product } from "./model";
import { exportable } from "./validate";

const mergedColumns = [2, 3, 4, 5, 10, 11];
const danger = /^[\s\u200b\ufeff]*[=+\-@＝＋－＠]/u;
const safeNumber = /^-(?:\d+(?:\.\d+)?|\.\d+)$/;
export const safeText = (value: string) => danger.test(value) && !safeNumber.test(value) ? "'" + value : value;
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char]!));

function groupLength(rows: string[][], start: number) {
  let end = start + 1;
  while (end < rows.length && (!rows[end][0] || rows[end][0].startsWith("DIAS DE ESTOQUE:"))) end++;
  if (rows[end]?.[0] === "RUPTURA") end++;
  return end - start;
}

export const toTsv = (rows: string[][]) => rows.map(row => row.map(value => {
  const safe = safeText(value.replace(/[\t\r\n]/g," "));
  return safe.includes('"') ? '"' + safe.replaceAll('"', '""') + '"' : safe;
}).join("\t")).join("\n");
export function toHtml(rows: string[][], layout: Layout) {
  return "<table><tbody>" + rows.map((row, index) => {
    const isStock = !row[0] || row[0].startsWith("DIAS DE ESTOQUE:");
    const rupture = row[0] === "RUPTURA";
    const startsGroup = rows[index + 1]?.[0].startsWith("DIAS DE ESTOQUE:");
    return "<tr>" + row.map((value, col) => {
      const merged = col !== 0 && layout === "merged" && mergedColumns.includes(col + 1);
      if (merged && (isStock || rupture)) return "";
      if (layout === "merged" && rupture && col >= 5 && col <= 8) return col === 5 ? '<td colspan="4"></td>' : "";
      return `<td${merged && startsGroup ? ` rowspan="${groupLength(rows, index)}"` : ""}>${escapeHtml(safeText(value))}</td>`;
    }).join("") + "</tr>";
  }).join("") + "</tbody></table>";
}

export async function copyRows(rows: string[][], layout: Layout) {
  const tsv = toTsv(rows);
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([new ClipboardItem({
        "text/plain": new Blob([tsv], {type: "text/plain"}),
        "text/html": new Blob([toHtml(rows, layout)], {type: "text/html"}),
      })]);
      return;
    } catch {
      // Some browsers permit plain text only.
    }
  }
  await navigator.clipboard.writeText(tsv);
}

export async function workbookBytes(rows: string[][], layout: Layout) {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("FLV");
  rows.forEach((values, index) => {
    const row = sheet.getRow(index + 1);
    values.forEach((value, column) => { row.getCell(column + 1).value = safeText(value); });
  });
  if (layout === "merged") {
    rows.forEach((row, index) => {
      if (rows[index + 1]?.[0].startsWith("DIAS DE ESTOQUE:")) {
        mergedColumns.forEach(column =>
          sheet.mergeCells(index + 1, column, index + groupLength(rows, index), column));
      }
      if (row[0] === "RUPTURA") sheet.mergeCells(index + 1, 6, index + 1, 9);
    });
  }
  return workbook.xlsx.writeBuffer();
}

export function download(blob: Blob, extension: "xlsx" | "tsv") {
  const date = new Intl.DateTimeFormat("sv-SE").format(new Date());
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `FLV_CONVERTIDO_${date}.${extension}`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function legacyRows(products: Product[], layout: Layout) {
  return products.filter(exportable).flatMap(product => {
    const row = Array<string>(11).fill("");
    row[0] = `DIAS DE ESTOQUE: ${product.stock}`;
    row.splice(layout === "merged" ? 5 : 1, 4, product.quantity, product.expiry, product.remaining, product.life);
    const output = [[product.item, product.code, product.invoice, product.checked, product.difference,
      ...headings, product.timestamp, product.inspector], row];
    for (const lot of product.additionalValidity) {
      const continuation = Array<string>(11).fill("");
      continuation.splice(layout === "merged" ? 5 : 1, 4, lot.quantity, lot.expiry, lot.remaining, lot.life);
      output.push(continuation);
    }
    if (product.rupture) output.push(["RUPTURA", ...Array<string>(10).fill("")]);
    return output;
  });
}
