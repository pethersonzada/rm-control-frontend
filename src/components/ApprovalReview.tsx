import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useWorkspace } from "../hooks/workspace";
import { statusLabel, type ApprovalCandidate, type ApprovalPreview } from "../domain/types";

export function ApprovalReview({candidates}:{candidates:ApprovalCandidate[]}) {
  const {remote,identity}=useWorkspace();
  const query=useQueryClient();
  const [store,setStore]=useState("");
  const [code,setCode]=useState("");
  const [selected,setSelected]=useState(()=>new Set(candidates.map(c=>c.plu)));
  const [preview,setPreview]=useState<ApprovalPreview|null>(null);
  const [reviewed,setReviewed]=useState(false);
  const [overwrite,setOverwrite]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  if(!remote||!identity||identity.role==="viewer"||!candidates.length)return null;
  const shop=store || (identity.stores.length===1?identity.stores[0]:"");
  const chosen=candidates.filter(c=>selected.has(c.plu));
  const conflicts=preview?.items.some(i=>i.previous!==null&&i.previous!==i.approval)??false;
  function reset(){setPreview(null);setReviewed(false);setOverwrite(false);setError("");setNotice("");}
  async function analyze(){
    if(!remote||busy)return;
    reset();setBusy(true);
    try{setPreview(await remote.approvalPreview(shop,code,chosen));}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  async function save(){
    if(!remote||!preview||busy||!reviewed||(conflicts&&!overwrite))return;
    setBusy(true);setError("");
    try{
      const result=await remote.approvalConfirm(shop,code,chosen,preview.snapshot,overwrite);
      await query.invalidateQueries();reset();setNotice(result.updated+" decisão(ões) oficial(is) atualizada(s). O status do chamado não mudou.");
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <section className="panel stack" aria-label="Revisão das aprovações por cor">
    <h2>Revisar aprovações por produto</h2>
    <p>O reconhecimento de cores é uma evidência candidata. Confirme o chamado exibido no D-Supply e os PLUs antes de gravar. Caso ainda não exista, importe a listagem textual primeiro.</p>
    <form className="stack" onSubmit={e=>{e.preventDefault();void analyze();}}>
      <fieldset disabled={busy}>
        <legend>Produtos identificados</legend>
        <div className="filter-grid">
          <label>Loja do print<select required value={shop} onChange={e=>{setStore(e.target.value);reset();}}><option value="">Selecione</option>{identity.stores.map(s=><option key={s}>{s}</option>)}</select></label>
          <label>Ocorrência do print<input required value={code} inputMode="numeric" pattern="[0-9]{1,40}" maxLength={40} onChange={e=>{setCode(e.target.value);reset();}}/></label>
        </div>
        {candidates.map(c=><label className="checkbox" key={c.plu}><input type="checkbox" checked={selected.has(c.plu)} onChange={e=>{setSelected(old=>{const next=new Set(old);if(e.target.checked)next.add(c.plu);else next.delete(c.plu);return next;});reset();}}/>{c.plu} · {statusLabel(c.approval)}</label>)}
      </fieldset>
      <button disabled={busy||!shop||!code||!chosen.length}>{busy?"Processando…":"Conferir associação no banco"}</button>
    </form>
    {preview&&<section className="stack" aria-label="Associação de produtos">
      <h3>Chamado {preview.code} · {preview.store}</h3>
      <p>Carga: {preview.load||"Não informada"} · Status oficial do chamado: {preview.official_status?statusLabel(preview.official_status):"Sem evidência registrada"} · Acompanhamento: {statusLabel(preview.status)}</p>
      <ul>{preview.items.map(item=><li key={item.plu}>{item.plu} · {item.description} · {item.package} · {item.previous?statusLabel(item.previous):"Sem decisão"} → {statusLabel(item.approval)}</li>)}</ul>
      <label className="checkbox"><input type="checkbox" checked={reviewed} disabled={busy} onChange={e=>setReviewed(e.target.checked)}/> Conferi a ocorrência, a carga, os produtos e as marcas no print.</label>
      {conflicts&&<label className="checkbox"><input type="checkbox" checked={overwrite} disabled={busy} onChange={e=>setOverwrite(e.target.checked)}/> Confirmo a substituição das decisões oficiais anteriores. O histórico será preservado.</label>}
      <button className="primary" disabled={busy||!reviewed||(conflicts&&!overwrite)} onClick={()=>void save()}>Gravar decisões por produto</button>
    </section>}
    {error&&<p role="alert" className="error">{error}</p>}{notice&&<p role="status">{notice}</p>}
  </section>;
}
