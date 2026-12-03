import { useState } from "react";
import { useWorkspace } from "../hooks/workspace";
import type { InstitutionalPlan } from "../domain/types";

export function downloadXlsx(blob: Blob, name: string) {
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");a.href=url;a.download=name;a.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function InstitutionalWorkbook({storeNames,standalone=false}:{storeNames:Record<string,string>;standalone?:boolean}) {
  const {remote,identity}=useWorkspace();
  const [file,setFile]=useState<File|null>(null);
  const [store,setStore]=useState("");
  const [plan,setPlan]=useState<InstitutionalPlan|null>(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [copied,setCopied]=useState("");
  const [error,setError]=useState("");
  const [part,setPart]=useState(0);
  if(!remote || !identity || identity.role==="viewer")return null;
  const selected=store || (identity.stores.length===1 ? identity.stores[0] : "");
  function reset(){setCopied("");setPlan(null);setNotice("");setError("");setPart(0);}
  async function analyze(){
    if(!file||!selected||!remote||busy)return;
    setBusy(true);reset();
    try{setPlan(await remote.institutionalPlan(file,selected));}
    catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  async function generate(){
    if(!file||!selected||!plan||!remote||busy)return;
    setBusy(true);setCopied("");setError("");setNotice("");
    try{
      downloadXlsx(await remote.institutionalFill(file,selected,plan.fingerprint),"consolidacao-atualizada.xlsx");
      setNotice("Cópia gerada. Abra a aba Consolidação_Chamados e confira os dados antes de enviar.");
    }catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  const content=<div className="stack">
    <p className="muted">Envie o Excel oficial para localizar os destinos sem alterar fórmulas.</p>
    <form className="stack" onSubmit={e=>{e.preventDefault();void analyze();}}>
      <label>Planilha institucional<input type="file" accept=".xlsx" required disabled={busy} onChange={e=>{setFile(e.target.files?.[0]??null);reset();}}/></label>
      <label>Loja<select required value={selected} disabled={busy} onChange={e=>{setStore(e.target.value);reset();}}>
        <option value="">Selecione</option>{identity.stores.map(s=><option value={s} key={s}>{storeNames[s]??s}</option>)}
      </select></label>
      <button className={plan?"secondary":"primary"} disabled={busy||!file||!selected}>{busy?"Processando…":"Analisar destinos e alterações"}</button>
    </form>
    {plan&&<section className="stack" aria-label="Prévia institucional">
      <p><strong>{plan.inserted}</strong> linhas novas · <strong>{plan.updated}</strong> situações atualizadas</p>
      {plan.warnings.length>0&&<ul>{plan.warnings.map((w,i)=><li key={i}>{w}</li>)}</ul>}
      <p className="muted">Aba Consolidação_Chamados · Cole cada bloco na primeira célula indicada.</p><div className="paste-blocks">
      {plan.blocks.slice(part*30,(part+1)*30).map((block,i)=><div className="paste-block" key={block.range+"-"+i}>
        <strong>{block.range}</strong><span className="muted">{block.text.split("\r\n").length} linha(s)</span>
        <button type="button" aria-label={"Copiar "+block.range} data-copied={copied===block.range} disabled={busy} onClick={async()=>{try{await navigator.clipboard.writeText(block.text);setCopied(block.range);setNotice("Copiado para o Excel. Cole em "+block.range+".");setError("");}catch{setCopied("");setNotice("");setError("Não foi possível acessar a área de transferência.");}}}>{copied===block.range?"Copiado ✓":"Copiar "+block.range}</button>
      </div>)}
      </div>
      {plan.blocks.length>30&&<div className="actions"><button disabled={part===0} onClick={()=>setPart(part-1)}>Anterior</button><span>Página {part+1}</span><button disabled={(part+1)*30>=plan.blocks.length} onClick={()=>setPart(part+1)}>Próxima</button></div>}
      <button className="primary" disabled={busy||plan.blocks.length===0} onClick={()=>void generate()}>Gerar Excel institucional atualizado</button>
    </section>}
    {notice&&<p role="status" className="notice">{notice}</p>}
    {error&&<p role="alert" className="error">{error}</p>}
  </div>;
  return standalone?<section className="form-section stack">{content}</section>:<details className="stack"><summary>Consolidação institucional: inserir e atualizar</summary>{content}</details>;
}
