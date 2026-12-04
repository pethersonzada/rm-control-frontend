import { useRef, useState } from "react";
import { demo } from "../services/api";
import { useWorkspace } from "../hooks/workspace";
import type { Occurrence, DivergenceFields } from "../domain/types";
import { downloadXlsx } from "./InstitutionalWorkbook";

function quantities(record:Occurrence,page:number):DivergenceFields["quantities"] {
  return record.items.slice((page-1)*12,page*12).map(item=>({
    expected:"",received:"",difference:item.quantity.replace(".",",")+" "+item.package
  }));
}
export function DivergenceDocument({record,standalone=false}:{record:Occurrence;standalone?:boolean}) {
  const {remote,identity}=useWorkspace();
  const [page,setPage]=useState(1);
  const [file,setFile]=useState<File|null>(null);
  const [fields,setFields]=useState<DivergenceFields>({
    store_name:record.destination,manager:"",responsible:"",supplier:[record.origin,record.reason].filter(Boolean).join(" · "),
    invoices:(record.invoices??[]).map(n=>n.number).join("; "),quantities:quantities(record,1)
  });
  const [busy,setBusy]=useState(false);
  const working=useRef(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  if(demo||!remote||!identity||identity.role==="viewer"||!record.items.length)return null;
  const pages=Math.ceil(record.items.length/12);
  const items=record.items.slice((page-1)*12,page*12);
  async function generate(){
    if(!remote||!file||working.current)return;
    working.current=true;setBusy(true);setError("");setNotice("");
    try{
      downloadXlsx(await remote.divergenceDocument(file,record,page,fields),"divergencia-pagina-"+page+".xlsx");
      setNotice("Documento gerado. No Excel, selecione Doc_Divergências de Recebimento e imprima ou salve a aba como PDF.");
    }catch(e){setError((e as Error).message);}
    finally{working.current=false;setBusy(false);}
  }
  const textFields=[["store_name","Nome da loja"],["manager","Gerente"],["responsible","Responsável RM"],["supplier","Fornecedor / CD"],["invoices","Notas fiscais de origem"]] as const;
  const content=<div className="stack"><p className="muted">Use o modelo oficial. Apenas os campos de preenchimento serão alterados.</p>
    <form className="stack" onSubmit={e=>{e.preventDefault();void generate();}}>
      <label>Modelo oficial<input required type="file" accept=".xlsx" disabled={busy} onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
      <fieldset disabled={busy} className="filter-grid">
      {textFields.map(([key,label])=><label key={key}>{label}<input required={key==="store_name"} maxLength={key==="invoices"||key==="supplier"?200:120} value={fields[key]} onChange={e=>setFields(old=>({...old,[key]:e.target.value}))}/></label>)}
      </fieldset>
      {pages>1&&<label>Página de produtos<select disabled={busy} value={page} onChange={e=>{const n=Number(e.target.value);setPage(n);setFields(old=>({...old,quantities:quantities(record,n)}));setNotice("");}}>
        {Array.from({length:pages},(_,i)=><option key={i} value={i+1}>{i+1} de {pages}</option>)}
      </select></label>}
      <div className="table-wrap entry-table" role="region" aria-label="Quantidades para o documento" tabIndex={0}><table><thead><tr><th scope="col">Produto</th><th scope="col" className="numeric">Qtd. NF</th><th scope="col" className="numeric">Qtd. conferida</th><th scope="col" className="numeric">Qtd. divergente</th></tr></thead><tbody>
        {items.map((item,i)=><tr key={item.code+"-"+i}><td>{item.code} · {item.description}<small>{item.quantity} {item.package}</small></td>{([["expected","Qtd. NF"],["received","Qtd. conferida"],["difference","Qtd. divergente"]] as const).map(([key,label])=><td key={key} className="numeric"><input aria-label={label+" "+item.code} disabled={busy} maxLength={80} value={fields.quantities[i]?.[key]??""} onChange={e=>setFields(old=>({...old,quantities:old.quantities.map((q,j)=>j===i?{...q,[key]:e.target.value}:q)}))}/></td>)}</tr>)}
      </tbody></table></div>
      <button className="primary" disabled={busy||!file}>{busy?"Gerando…":"Baixar documento oficial XLSX"}</button>
    </form>
    {notice&&<p role="status" className="notice">{notice}</p>}{error&&<p role="alert" className="error">{error}</p>}
  </div>;
  return standalone ? <section className="form-section stack"><h2>Gerar documento institucional</h2>{content}</section> : <details className="stack"><summary>Gerar documento institucional de divergência</summary>{content}</details>;
}
