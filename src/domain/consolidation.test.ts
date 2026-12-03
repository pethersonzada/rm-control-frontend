import { expect, it } from "vitest";
import { consolidationTsv } from "./consolidation";
import type { Occurrence } from "./types";

it("separa as colunas com fórmulas e conserva zero e ausência", () => {
  const item = {code:"901",description:"Sintético",quantity:"1",package:"CX-1",total:null};
  const record: Occurrence = {code:"81",destination:"019",load:"",origin:"=X",reason:"FALTA",status:"FINALIZADO",
    items:[item,{...item,total:"0.00"}]};
  expect(consolidationTsv([record],"A:D")).toBe("\t019\t\t901\r\n\t019\t\t901");
  expect(consolidationTsv([record],"G:L")).toContain("1\t\t81\tFINALIZADO\r\nFALTA\tCX-1\t1\t0,00");
  expect(consolidationTsv([record],"P")).toBe("'=X\r\n'=X");
});
