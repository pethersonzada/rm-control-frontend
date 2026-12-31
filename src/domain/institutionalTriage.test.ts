import {describe,expect,it} from "vitest";
import {parseSupply,parsePastedTable,splitCombined,triage,changesFor,statusBlocks,missingOccurrences,missingOccurrencesTsv,type TargetRow} from "./institutionalTriage";

export const header=["DATA RECEBIMENTO","LOJA","N° BDV","PLU","DESCRIÇÃO PRODUTO","CATEGORIA","TIPO DA  DIVERGÊNCIA","VOLUME","QTD DIVERGENTE","VALOR DA DIVERGÊNCIA","N° CHAMADO","SITUAÇÃO DO CHAMADO","DATA RETORNO CD","PRAZO X STATUS","DIAS EM ABERTO","CD ORIGEM"];
export function supply(code:string,status:string,products:string[],store="002"){
 return [code+"\t001-CD EXEMPLO\t"+store+"-LOJA TESTE\t123\tManual","FALTA\t01/01/2026 10:00:00","operador\t02/01/2026 10:00:00","aprovador\tMOTORISTA FICTICIO\tTOCO\tPLACA\t"+status+"\t","CÓDIGO","","PRODUTO",...products.map(p=>p+"\tPRODUTO FICTICIO\t1\tCX-12\t")].join("\n");
}
const target=(row:number,code:string,plu:string,status="AGU. ANÁLISE",store="2 - LOJA TESTE"):TargetRow=>({row,code,plu,status,store,description:"Produto teste",editable:true});
describe("triagem institucional",()=>{
 it("cruza loja, chamado e PLU, sem confundir lojas ou itens",()=>{
  const source=parseSupply([supply("90001","APROVADO",["101"]),supply("90001","REPROVADO",["101"],"003"),supply("90002","REPROVADO",["102"])].join("\n"));
  const rows=triage(source,[target(8,"90001","101"),target(9,"90001","102"),target(10,"90002","102"),target(11,"90001","101","PENDENTE","3 - LOJA TESTE")],"002");
  expect(rows.map(r=>r.kind)).toEqual(["automatic","unmatched","automatic"]);
  expect(changesFor(rows,{})).toEqual([{row:8,before:"AGU. ANÁLISE",after:"APROVADO"},{row:10,before:"AGU. ANÁLISE",after:"REPROVADO"}]);
  expect(statusBlocks(changesFor(rows,{})).map(b=>b.range)).toEqual(["L8","L10"]);
 });
 it("finalizado exige decisão por produto e mantém aprovados/reprovados anteriores",()=>{
  const rows=triage(parseSupply(supply("90001","FINALIZADO",["101","102","103","104","105"])),[
    target(8,"90001","101","APROVADO"),target(9,"90001","102","REPROVADO"),target(10,"90001","103"),target(11,"90001","104"),target(12,"90001","105")
  ],"2");
  expect(rows.map(r=>r.kind)).toEqual(["preserved","preserved","review","review","review"]);
  expect(()=>changesFor(rows,{10:"APROVADO"})).toThrow("Resolva todas");
  expect(statusBlocks(changesFor(rows,{10:"APROVADO",11:"REPROVADO",12:"manter"}))).toEqual([{range:"L10:L11",text:"APROVADO\r\nREPROVADO"}]);
 });
 it("preserva decisões divergentes, fórmulas, status desconhecidos e chaves repetidas",()=>{
  const source=parseSupply(supply("90001","REPROVADO",["101","102","103","104","105","106","106"]));
  const rows=triage(source,[target(8,"90001","101","APROVADO"),{...target(9,"90001","102"),editable:false},target(10,"90001","103",""),target(11,"90001","104"),target(12,"90001","104"),target(13,"90001","105"),target(14,"90001","106")],"2");
  expect(rows.map(r=>r.kind)).toEqual(["conflict","conflict","conflict","review","review","automatic","conflict"]);
  expect(changesFor(rows,{8:"REPROVADO",11:"manter",12:"manter"}).map(c=>c.row)).toEqual([13]);
 });
 it("separa TXT combinado e exige endereço físico explícito",()=>{
  const text=[header.join("\t"),["01/01/2026","2 - LOJA TESTE","21","101","Produto teste","","FALTA","CX","1","-20,10","90001","AGU. ANÁLISE","","","-","CD TESTE"].join("\t")].join("\n");
  const combined=splitCombined(supply("90001","FINALIZADO",["101"])+"\n---\nagora a planilha de chamados:\n"+text);
  expect(parseSupply(combined.source)).toHaveLength(1);
  expect(()=>parsePastedTable(combined.table,0)).toThrow("primeira linha");
  expect(parsePastedTable(combined.table,19)[0]).toMatchObject({row:19,code:"90001",plu:"101",status:"AGU. ANÁLISE"});
  expect(()=>parsePastedTable(combined.table+"\n01/01/2026\t002",19)).toThrow("seleção incompleta");
 });
});

it("reconhece quantidade decimal sem zero à esquerda",()=>{
 const source=parseSupply(supply("90001","APROVADO",["101"]).replace("\t1\tCX-12","\t.8\tKG-1"));
 expect(source[0].products.get("101")).toBe(1);
});

it("identifica chamados ausentes independentemente do status e produz relação auxiliar",()=>{
 const source=parseSupply(supply("65741","AGU. CONFERENCIA LOJA",["17284"],"019")+"\n"+supply("65743","AGU. CONFERENCIA LOJA",["22175"],"019"));
 const targets=[target(8,"65384","17284","AGU. ANÁLISE","019")];
 const missing=missingOccurrences(source,targets,"019-BEZERROS");
 expect(missing.map(record=>record.code)).toEqual(["65741","65743"]);
 const tsv=missingOccurrencesTsv(missing);
 expect(tsv).toContain("65741");
 expect(tsv).toContain("17284");
 expect(tsv).toContain("65743");
 expect(tsv).toContain("22175");
 expect(tsv.split("\r\n")[0]).toContain("CHAMADO");
});

it("não duplica produtos quando a mesma tela do D-Supply é colada duas vezes",()=>{
 const repeated=parseSupply(supply("65741","AGU. CONFERENCIA LOJA",["17284"],"019")+"\n"+supply("65741","AGU. CONFERENCIA LOJA",["17284"],"019"));
 const missing=missingOccurrences(repeated,[target(8,"65384","17284","AGU. ANÁLISE","019")],"019");
 expect(missing).toHaveLength(1);
 expect(missing[0].products.get("17284")).toBe(1);
 expect(missingOccurrencesTsv(missing).split("\r\n")).toHaveLength(2);
});
