import type { InventoryResult } from "./types";

// Values are stored as text deliberately: decimal strings and identifiers must not
// be rounded or interpreted as formulas by spreadsheet software. No totals are inferred.
export async function inventoryWorkbook(result: InventoryResult, store: string) {
  const {default: ExcelJS} = await import("exceljs");
  const book = new ExcelJS.Workbook();
  const items = book.addWorksheet("Inventário");
  items.addRow(["Loja","PLU","Quantidade informada","Valor informado","Quantidade normalizada","Unidade normalizada","Referência"]);
  const links = book.addWorksheet("Chamados vinculados");
  links.addRow(["Loja","PLU","Chamado","Motivo","Quantidade","Embalagem","Valor informado","Quantidade normalizada","Unidade normalizada","Referência"]);
  for (const item of result.items) {
    items.addRow([store,item.code,item.inventory_quantity,item.inventory_value,item.inventory_normalized?.quantity??null,item.inventory_normalized?.unit??null,item.inventory_normalized?.reference??null]);
    for (const pending of item.pending) {
      links.addRow([store,item.code,pending.occurrence,pending.reason,pending.quantity,pending.package,pending.total,pending.normalized?.quantity??null,pending.normalized?.unit??null,pending.normalized?.reference??null]);
    }
  }
  for (const sheet of [items,links]) {
    sheet.getRow(1).font = {bold:true};
    sheet.views = [{state:"frozen",ySplit:1}];
    sheet.columns.forEach(column=>{column.width=24;});
  }
  book.addWorksheet("Notas").addRow([result.note]);
  return book.xlsx.writeBuffer();
}
export async function downloadInventoryReport(result: InventoryResult, store: string) {
  const bytes = await inventoryWorkbook(result,store);
  const url = URL.createObjectURL(new Blob([bytes],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
  const anchor = document.createElement("a");
  anchor.href=url;anchor.download="rm-control-inventario.xlsx";anchor.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
