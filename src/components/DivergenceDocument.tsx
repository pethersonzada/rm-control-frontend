import { useState } from "react";
import { useWorkspace } from "../hooks/workspace";
import type { Occurrence, DivergenceFields } from "../domain/types";
import { downloadXlsx } from "./InstitutionalWorkbook";

function quantities(record:Occurrence,page:number):DivergenceFields["quantities"] {
  return record.items.slice((page-1)*12,page*12).map(item=>({
    expected:"",received:"",difference:item.quantity.replace(".",",")+" "+item.package
  }));
}
export function DivergenceDocument({record}:{record:Occurrence}) {
  const {remote,identity}=useWorkspace();
  const [page,setPage]=useState(1);
  const [file,setFile]=useState<File|null>(null);
  const [fields,setFields]=useState<DivergenceFields>({
    store_name:record.destination,manager:"",responsible:"",supplier:[record.origin,record.reason].filter(Boolean).join(" · "),
    invoices:(record.invoices??[]).map(n=>n.number).join("; "),quantities:quantities(record,1)
  });
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  if(!remote||!identity||identity.role==="viewer"||!record.items.length)return null;
  const pages=Math.ceil(record.items.length/12);
  const items=record.items.slice((page-1)*12,page*12);
  async function generate(){
    if(!remote||!file||busy)return;
    setBusy(true);setError("");setNotice("");
    try{
      downloadXlsx(await remote.divergenceDocument(file,record,page,fields),"divergencia-pagina-"+page+".xlsx");
      setNotice("Documento gerado. No Excel, selecione Doc_Divergências de Recebimento e imprima ou salve a aba como PDF.");
    }catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  const textFields=[["store_name","Nome da loja"],["manager","Gerente"],["responsible","Responsável RM"],["supplier","Fornecedor / CD"],["invoices","Notas fiscais de origem"]] as const;
  return <details className="stack"><summary>Gerar documento institucional de divergência</summary>
    <p>Envie o Excel institucional original. A cópia preserva a aba oficial, suas assinaturas e a área de impressão.</p>
    <form className="stack" onSubmit={e=>{e.preventDefault();void generate();}}>
      <label>Modelo oficial<input required type="file" accept=".xlsx" disabled={busy} onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
      <fieldset disabled={busy} className="filter-grid">
      {textFields.map(([key,label])=><label key={key}>{label}<input required={key==="store_name"} maxLength={key==="invoices"||key==="supplier"?200:120} value={fields[key]} onChange={e=>setFields(old=>({...old,[key]:e.target.value}))}/></label>)}
      </fieldset>
      {pages>1&&<label>Página de produtos<select disabled={busy} value={page} onChange={e=>{const n=Number(e.target.value);setPage(n);setFields(old=>({...old,quantities:quantities(record,n)}));setNotice("");}}>
        {Array.from({length:pages},(_,i)=><option key={i} value={i+1}>{i+1} de {pages}</option>)}
      </select></label>}
      <p>Informe as quantidades originais e as unidades conforme a conferência. Dados ausentes permanecem vazios; o sistema não presume fatores de embalagem.</p>
      {items.map((item,i)=><fieldset className="stack" disabled={busy} key={item.code+"-"+i}>
        <legend>{item.code} · {item.description}</legend>
        <p className="muted">Divergência registrada: {item.quantity} {item.package}</p>
        <div className="filter-grid">{([["expected","Qtd. NF"],["received","Qtd. conferida"],["difference","Qtd. divergente"]] as const).map(([key,label])=><label key={key}>{label}<input maxLength={80} value={fields.quantities[i]?.[key]??""} onChange={e=>setFields(old=>({...old,quantities:old.quantities.map((q,j)=>j===i?{...q,[key]:e.target.value}:q)}))}/></label>)}</div>
      </fieldset>)}
      <button className="primary" disabled={busy||!file}>{busy?"Gerando…":"Baixar documento oficial XLSX"}</button>
    </form>
    {notice&&<p role="status">{notice}</p>}{error&&<p role="alert" className="error">{error}</p>}
  </details>;
}
