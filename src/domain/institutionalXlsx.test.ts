import JSZip from "jszip";
import {expect,it} from "vitest";
import {openInstitutional} from "./institutionalXlsx";
import {changesFor,parseSupply,triage} from "./institutionalTriage";

const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const headers=["DATA RECEBIMENTO","LOJA","N° BDV","PLU","DESCRIÇÃO PRODUTO","CATEGORIA","TIPO DA DIVERGÊNCIA","VOLUME","QTD DIVERGENTE","VALOR DA DIVERGÊNCIA","N° CHAMADO","SITUAÇÃO DO CHAMADO","DATA RETORNO CD","PRAZO X STATUS","DIAS EM ABERTO","CD ORIGEM"];
const inline=(r:string,v:string,s="1")=>'<c r="'+r+'" s="'+s+'" t="inlineStr"><is><t>'+v+'</t></is></c>';
const num=(r:string,v:number)=>'<c r="'+r+'" s="1"><v>'+v+'</v></c>';
function row(n:number,plu:number,status:number,formula=false){
 return '<row r="'+n+'" ht="21">'+inline("B"+n,"2 - LOJA TESTE")+num("D"+n,plu)+inline("E"+n,"PRODUTO FICTÍCIO")+num("J"+n,-25)+num("K"+n,90001)+'<c r="L'+n+'" s="4" t="s">'+(formula?"<f>IF(1,1,0)</f>":"")+'<v>'+status+'</v></c><c r="M'+n+'" s="8"><f>IF(L'+n+'="APROVADO",1,0)</f><v>0</v></c></row>';
}
async function fixture(){
 const zip=new JSZip();
 const originalFile=(path:string,value:string)=>zip.file(path,value,{createFolders:false});
 originalFile("xl/workbook.xml",'<workbook xmlns="'+ns+'" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Consolidação_Chamados" sheetId="1" r:id="rId7"/></sheets></workbook>');
 originalFile("xl/_rels/workbook.xml.rels",'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId7" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet7.xml"/></Relationships>');
 const sheet='<worksheet xmlns="'+ns+'"><sheetData><row r="7">'+headers.map((h,i)=>inline(String.fromCharCode(65+i)+"7",h)).join("")+'</row>'+row(8,101,0)+row(9,102,0)+row(10,103,1)+row(11,104,0,true)+row(12,105,0)+'</sheetData><mergeCells count="1"><mergeCell ref="L12:M12"/></mergeCells></worksheet>';
 originalFile("xl/worksheets/sheet7.xml",sheet);
 originalFile("xl/sharedStrings.xml",'<sst xmlns="'+ns+'" count="5" uniqueCount="2"><si><t>AGU. ANÁLISE</t></si><si><t>APROVADO</t></si></sst>');
 originalFile("xl/styles.xml","<styles>original</styles>");
 originalFile("xl/worksheets/sheet2.xml","<worksheet>outra aba</worksheet>");
 originalFile("xl/drawings/drawing1.xml","<drawing>original</drawing>");
 return {zip,sheet,bytes:await zip.generateAsync({type:"arraybuffer",compression:"DEFLATE"})};
}
const arrayBuffer=(blob:Blob)=>new Promise<ArrayBuffer>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result as ArrayBuffer);reader.onerror=reject;reader.readAsArrayBuffer(blob);});
it("altera só células L autorizadas e preserva todos os demais conteúdos do pacote",async()=>{
 const original=await fixture();
 const workbook=await openInstitutional(original.bytes);
 expect(workbook.rows.map(r=>r.editable)).toEqual([true,true,true,false,false]);
 const list="90001\t001-CD TESTE\t002-LOJA TESTE\t100\tManual\nFALTA\t01/01/2026 10:00:00\noperador\t02/01/2026 10:00:00\naprovador\tMOTORISTA TESTE\tTOCO\tPLACA\tFINALIZADO\t\n"+[101,102,103,104,105].map(n=>n+"\tPRODUTO FICTÍCIO\t1\tCX-1\t").join("\n");
 const review=triage(parseSupply(list),workbook.rows,"2");
 expect(review.map(r=>r.kind)).toEqual(["review","review","preserved","conflict","conflict"]);
 const blob=await workbook.export(changesFor(review,{8:"APROVADO",9:"REPROVADO"}));
 const updated=await JSZip.loadAsync(await arrayBuffer(blob));
 expect(Object.keys(updated.files).sort()).toEqual(Object.keys(original.zip.files).sort());
 for(const path of Object.keys(original.zip.files).filter(p=>!original.zip.files[p].dir)){
  const before=await original.zip.file(path)!.async("string");
  const after=await updated.file(path)!.async("string");
  if(path==="xl/worksheets/sheet7.xml")expect(after).toBe(original.sheet.replace('<c r="L8" s="4" t="s"><v>0','<c r="L8" s="4" t="s"><v>1').replace('<c r="L9" s="4" t="s"><v>0','<c r="L9" s="4" t="s"><v>2'));
  else if(path==="xl/sharedStrings.xml")expect(after).toBe(before.replace('uniqueCount="2"','uniqueCount="3"').replace("</sst>","<si><t>REPROVADO</t></si></sst>"));
  else expect(after).toBe(before);
 }
 await expect(workbook.export([{row:11,before:"AGU. ANÁLISE",after:"APROVADO"}])).rejects.toThrow("Destino inválido");
 await expect(workbook.export([{row:12,before:"AGU. ANÁLISE",after:"APROVADO"}])).rejects.toThrow("Destino inválido");
});
