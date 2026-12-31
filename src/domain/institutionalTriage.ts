export type Decision="APROVADO"|"REPROVADO"|"manter";
export type TargetRow={row:number;store:string;code:string;plu:string;description:string;status:string;editable:boolean};
export type SourceOccurrence={store:string;code:string;status:string;products:Map<string,number>};
export type ReviewKind="automatic"|"review"|"conflict"|"preserved"|"unmatched";
export type ReviewRow=TargetRow & {official:string;matched:boolean;kind:ReviewKind;reason:string;automatic?:Exclude<Decision,"manter">};
export const normalize=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toUpperCase().replace(/\s+/g," ");
export function storeCode(s:string){const m=s.trim().match(/^(\d+)(?:\s*-.*)?$/);return m?m[1].replace(/^0+(?=\d)/,""):"";}
const identifier=(s:string)=>/^\d{1,40}$/.test(s.trim())?s.trim().replace(/^0+(?=\d)/,""):"";
const key=(store:string,code:string)=>JSON.stringify([storeCode(store),identifier(code)]);
const itemKey=(r:TargetRow)=>JSON.stringify([storeCode(r.store),identifier(r.code),identifier(r.plu)]);
const pending=new Set(["AGU. ANALISE","AGU. RECONFERENCIA","AGU. CONFERENCIA","AGU. CONFERENCIA LOJA","AGU. ANALISE RETORNO","EM ANALISE","EM ANALISE RETORNO","PENDENTE","AGUARDANDO ANALISE","AGUARDANDO CONFERENCIA"]);
const knownOfficial=new Set([...pending,"APROVADO","REPROVADO","FINALIZADO","CANCELADO","FORA DO PRAZO"]);
const headers=["DATA RECEBIMENTO","LOJA","N° BDV","PLU","DESCRIÇÃO PRODUTO","CATEGORIA","TIPO DA DIVERGÊNCIA","VOLUME","QTD DIVERGENTE","VALOR DA DIVERGÊNCIA","N° CHAMADO","SITUAÇÃO DO CHAMADO","DATA RETORNO CD","PRAZO X STATUS","DIAS EM ABERTO","CD ORIGEM"];
const headerNorm=(s:string)=>normalize(s).replace(/[º°]/g,"°");
export function isInstitutionalHeader(fields:string[]){
  return fields.length>=16&&headers.every((h,i)=>headerNorm(fields[i]??"")===headerNorm(h));
}
export function splitCombined(text:string){
  const lines=text.replace(/^\uFEFF/,"").split(/\r?\n/);
  const at=lines.findIndex(l=>isInstitutionalHeader(l.split("\t")));
  return at<0?{source:text,table:""}:{source:lines.slice(0,at).join("\n"),table:lines.slice(at).join("\n")};
}
export function parseSupply(text:string){
  if(text.length>5_000_000)throw new Error("Texto acima de 5 MB. Divida a listagem.");
  const records:SourceOccurrence[]=[];
  let current:SourceOccurrence|undefined;
  for(const line of splitCombined(text).source.split(/\r?\n/)){
    const f=line.split("\t").map(s=>s.trim());
    if(identifier(f[0]??"")&&/^\d+\s*-/.test(f[1]??"")&&/^\d+\s*-/.test(f[2]??"")&&f.length>=5){
      current={store:storeCode(f[2]),code:identifier(f[0]),status:"",products:new Map()};
      records.push(current);
      if(f.length>=11&&knownOfficial.has(normalize(f[10])))current.status=normalize(f[10]);
      continue;
    }
    if(!current)continue;
    if(identifier(f[0]??"")&&f.length>=4&&f[1]&&/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(f[2]??"")&&/^[A-ZÀ-Ú]+-\d+$/i.test(f[3]??"")){
      const plu=identifier(f[0]);current.products.set(plu,(current.products.get(plu)??0)+1);continue;
    }
    // The driver / vehicle / plate / status line ends with the official status.
    const last=normalize(f.filter(Boolean).at(-1)??"");
    if(f.length>=4&&knownOfficial.has(last))current.status=last;
  }
  if(!records.length||!records.some(x=>x.status))throw new Error("Nenhum chamado com situação reconhecida. Cole a listagem do D-Supply com os produtos expandidos.");
  return records;
}
export function parsePastedTable(text:string,firstRow:number):TargetRow[]{
  if(text.length>5_000_000)throw new Error("Texto acima de 5 MB. Divida a seleção.");
  if(!Number.isInteger(firstRow)||firstRow<8||firstRow>100000)throw new Error("Informe a primeira linha real de dados no Excel (a partir de 8).");
  const lines=text.replace(/^\uFEFF/,"").split(/\r?\n/);
  const at=lines.findIndex(l=>isInstitutionalHeader(l.split("\t")));
  if(at<0)throw new Error("Cole a tabela completa com o cabeçalho institucional de A a P.");
  const body=lines.slice(at+1);
  while(body.length&&body.at(-1)?.trim()==="")body.pop();
  const rows:TargetRow[]=[];
  body.forEach((line,i)=>{
    const f=line.split("\t");
    if(!line.trim())return; // maintain physical row offset
    if(f.length!==16)throw new Error("Linha "+(firstRow+i)+": seleção incompleta ou quebra de linha dentro de uma célula. Envie o XLSX.");
    if(!f[3]?.trim()&&!f[10]?.trim())return;
    if(!identifier(f[3])||!identifier(f[10])||!storeCode(f[1]))throw new Error("Linha "+(firstRow+i)+": loja, chamado ou PLU inválido. Revise a seleção ou use XLSX.");
    rows.push({row:firstRow+i,store:f[1],code:identifier(f[10]),plu:identifier(f[3]),description:f[4],status:f[11],editable:!f[11].trim().startsWith("=")});
  });
  if(!rows.length)throw new Error("Nenhuma linha de chamado na seleção.");
  if(firstRow+body.length>100001)throw new Error("Seleção fora do limite de 100 mil linhas.");
  return rows;
}
export function triage(source:SourceOccurrence[],targets:TargetRow[],selectedStore:string):ReviewRow[]{
  const store=storeCode(selectedStore);
  if(!store)throw new Error("Selecione a loja.");
  const lookup=new Map<string,SourceOccurrence[]>();
  for(const record of source){const k=key(record.store,record.code);lookup.set(k,[...(lookup.get(k)??[]),record]);}
  const counts=new Map<string,number>();
  const scoped=targets.filter(row=>storeCode(row.store)===store);
  if(!scoped.length)throw new Error("Nenhuma linha da loja selecionada na planilha.");
  for(const row of scoped){const k=itemKey(row);counts.set(k,(counts.get(k)??0)+1);}
  return scoped.map(row=>{
    const matches=lookup.get(key(row.store,row.code))??[];
    const record=matches[0];
    const official=record?.status??"";
    let matched=false;
    const result=(kind:ReviewKind,reason:string,automatic?:Exclude<Decision,"manter">):ReviewRow=>({...row,kind,reason,official,automatic,matched});
    if(!record)return result("unmatched","Chamado não localizado na listagem.");
    if(matches.length!==1)return result("conflict","Chamado repetido na listagem.");
    const productCount=record.products.get(identifier(row.plu))??0;
    if(productCount===0)return result("unmatched","PLU ausente na listagem do chamado.");
    if(productCount!==1)return result("conflict","PLU repetido no D-Supply. Conferir a origem.");
    matched=true;
    const old=normalize(row.status);
    if(old==="APROVADO"||old==="REPROVADO"){
      return official==="APROVADO"||official==="REPROVADO"
        ? official!==old?result("conflict","Decisão já registrada diverge da situação oficial. Preservada."):result("preserved","Decisão já registrada.")
        :result("preserved","Decisão já registrada; finalização não determina aprovação individual.");
    }
    if(!row.editable)return result("conflict","Célula protegida, mesclada ou calculada. Preservada.");
    if(!pending.has(old))return result("conflict","Situação da planilha não reconhecida como pendente. Preservada.");
    if(!official)return result("conflict","Situação oficial ausente.");
    if(official==="FINALIZADO")return result("review",(counts.get(itemKey(row))??0)>1?"Finalizado; chave repetida na planilha. Conferir esta linha.":"Finalizado; confira a aprovação individual.");
    if(official==="APROVADO"||official==="REPROVADO"){
      if((counts.get(itemKey(row))??0)>1)return result("review","Chave repetida na planilha. Conferir esta linha.");
      return result("automatic","Situação oficial conclusiva.",official);
    }
    return result("preserved","Sem decisão oficial conclusiva.");
  });
}
export type Change={row:number;before:string;after:Exclude<Decision,"manter">};
export function changesFor(rows:ReviewRow[],decisions:Record<number,Decision>):Change[]{
  if(rows.some(r=>r.kind==="review"&&!decisions[r.row]))throw new Error("Resolva todas as conferências individuais antes de exportar.");
  return rows.flatMap(r=>{
    const after=r.kind==="automatic"?r.automatic:r.kind==="review"?decisions[r.row]:undefined;
    return after==="APROVADO"||after==="REPROVADO"?[{row:r.row,before:r.status,after}]:[];
  });
}
export function statusBlocks(changes:Change[]){
  const blocks:{start:number;end:number;values:string[]}[]=[];
  for(const change of [...changes].sort((a,b)=>a.row-b.row)){
    const last=blocks.at(-1);
    if(last&&last.end+1===change.row){last.end=change.row;last.values.push(change.after);}
    else blocks.push({start:change.row,end:change.row,values:[change.after]});
  }
  return blocks.map(b=>({range:"L"+b.start+(b.end===b.start?"":":L"+b.end),text:b.values.join("\r\n")}));
}

/** Occurrences absent from the selected store's target, irrespective of status. */
export function missingOccurrences(source:SourceOccurrence[],targets:TargetRow[],selectedStore:string){
  const selected=storeCode(selectedStore);
  const existing=new Set(targets.filter(row=>storeCode(row.store)===selected).map(row=>identifier(row.code)));
  const unique=new Map<string,SourceOccurrence>();
  for(const record of source){
    if(storeCode(record.store)!==selected)continue;
    const code=identifier(record.code);
    if(!code||existing.has(code))continue;
    const previous=unique.get(code);
    if(!previous){unique.set(code,{...record,products:new Map(record.products)});continue;}
    // Repeated copies of the same screen must not double the product count.
    for(const [plu,count] of record.products)previous.products.set(plu,Math.max(previous.products.get(plu)??0,count));
    if(previous.status!==record.status)previous.status="SITUAÇÕES DIVERGENTES: REVISAR";
  }
  return [...unique.values()];
}
export function missingOccurrencesTsv(records:SourceOccurrence[]){
  const rows=[["CHAMADO","LOJA","SITUAÇÃO D-SUPPLY","PLU","OCORRÊNCIAS DO PLU"]];
  for(const record of records){
    if(record.products.size===0)rows.push([record.code,record.store,record.status,"",""]);
    for(const [plu,count] of record.products)rows.push([record.code,record.store,record.status,plu,String(count)]);
  }
  return rows.map(fields=>fields.map(field=>field.replace(/[\t\r\n]/g," ")).join("\t")).join("\r\n");
}
