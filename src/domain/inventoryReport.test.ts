import {describe, expect, it} from "vitest";
import ExcelJS from "exceljs";
import {inventoryWorkbook} from "./inventoryReport";

describe("relatório de inventário",()=>{
  it("preserva PLU, decimais, ausência de valor e vínculos sem repetir a divergência",async()=>{
    const bytes=await inventoryWorkbook({note:"Apenas conferência",items:[{code:"000123",inventory_quantity:"2.00000000",inventory_value:null,pending:[{occurrence:"000001",reason:"=SUM(1)",quantity:"0.12345678",package:"CX",total:"0.00"},{occurrence:"000002",reason:"FALTA",quantity:"1",package:"UN",total:null}]}]},"007");
    const book=new ExcelJS.Workbook();await book.xlsx.load(bytes);
    const inventory=book.getWorksheet("Inventário")!;
    const links=book.getWorksheet("Chamados vinculados")!;
    expect(inventory.rowCount).toBe(2);expect(links.rowCount).toBe(3);
    expect(inventory.getCell("A2").value).toBe("007");
    expect(inventory.getCell("B2").value).toBe("000123");
    expect(inventory.getCell("C2").value).toBe("2.00000000");
    expect(inventory.getCell("D2").value).toBeNull();
    expect(links.getCell("D2").value).toBe("=SUM(1)");
    expect(links.getCell("E2").value).toBe("0.12345678");
    expect(links.getCell("G2").value).toBe("0.00");
    expect(links.getCell("G3").value).toBeNull();
  });
});
