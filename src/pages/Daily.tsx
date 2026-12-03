import {useState, useRef} from "react";
import {useQuery, useQueryClient} from "@tanstack/react-query";
import {useWorkspace} from "../hooks/workspace";
import type {Receipt, ReceiptInput} from "../domain/types";
import {QueryState} from "../components/QueryState";

const labels={AGUARDANDO:"Aguardando",RECEBIDO:"Recebido",NAO_RECEBIDO:"Não recebido"};
const optional = [
  ["check_in","Check-in","time"],["finished","Conclusão","time"],["checker","Conferente","text"],
  ["category","Categoria","text"],["reason","Motivo do não recebimento","text"],
  ["notes","Observação","text"],["ticket","Código do chamado vinculado","text"],
] as const;

export default function Daily(){
  const {identity,remote}=useWorkspace();
  const client=useQueryClient();
  const [store,setStore]=useState(identity?.stores[0]??"");
  const [day,setDay]=useState(()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Recife"}).format(new Date()));
  const [offset,setOffset]=useState(0);
  const [editor,setEditor]=useState<Receipt|"new"|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const attempt=useRef({key:"",payload:""});
  const stores=useQuery({queryKey:["stores"],queryFn:({signal})=>remote!.stores(signal)});
  const list=useQuery({queryKey:["receipts",store,day,offset],enabled:!!store&&!!day,queryFn:({signal})=>remote!.receipts(store,day,offset,signal)});
  const current=editor && editor!=="new" ? editor : undefined;
  function open(row:Receipt|"new"){attempt.current={key:"",payload:""};setMessage("");setEditor(row);}
  return <>
    <div className="page-heading"><h1>Recebimento diário</h1>{identity?.role!=="viewer"&&<button className="primary" disabled={!!editor||!store||!day} onClick={()=>open("new")}>Agendar recebimento</button>}</div>
    <fieldset className="filter-grid" disabled={!!editor}><label>Loja<select value={store} onChange={e=>{setStore(e.target.value);setOffset(0);}}>
      {identity?.stores.map(code=><option key={code} value={code}>{stores.data?.find(s=>s.code===code)?.name??code}</option>)}</select></label>
      <label>Data da fila<input type="date" value={day} onChange={e=>{setDay(e.target.value);setOffset(0);}}/></label>
    </fieldset>
    {editor&&<form key={current?.id??"new"} className="panel stack" onSubmit={async e=>{
      e.preventDefault();if(busy)return;
      const f=new FormData(e.currentTarget);
      const data:ReceiptInput={...Object.fromEntries(optional.map(([field])=>[field,String(f.get(field)??"").trim()||null])) as Pick<ReceiptInput,typeof optional[number][0]>,
        store, day, supplier:String(f.get("supplier")), sequence:Number(f.get("sequence")),status:f.get("status") as ReceiptInput["status"]};
      const payload=JSON.stringify(data);
      if(attempt.current.payload!==payload)attempt.current={key:crypto.randomUUID(),payload};
      setBusy(true);setMessage("");
      try{await remote!.saveReceipt(data,attempt.current.key,current);await client.invalidateQueries({queryKey:["receipts"]});setEditor(null);setMessage("Recebimento salvo.");}
      catch(err){setMessage((err as Error).message);}finally{setBusy(false);}
    }}>
      <h2>{current?"Editar recebimento":"Novo recebimento"}</h2><fieldset className="filter-grid" disabled={busy}>
      <label>Fornecedor<input name="supplier" required maxLength={200} defaultValue={current?.supplier}/></label>
      <label>Ordem<input name="sequence" type="number" min="1" max="100000" required defaultValue={current?.sequence}/></label>
      <label>Situação<select name="status" defaultValue={current?.status}>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      {optional.map(([field,label,type])=><label key={field}>{label}<input name={field} type={type} defaultValue={current?.[field]??""}/></label>)}</fieldset>
      <div className="actions"><button className="primary" disabled={busy}>Salvar recebimento</button><button type="button" disabled={busy} onClick={()=>setEditor(null)}>Cancelar</button></div>
    </form>}
    {message&&<p role="status">{message}</p>}
    <div className="actions"><button disabled={busy||!store||!day} onClick={async()=>{
      setBusy(true);try{const blob=await remote!.dailyExport(store,day);const url=URL.createObjectURL(blob);
        const a=document.createElement("a");a.href=url;a.download="recebimento-gerencial-"+day+".xlsx";a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
      }catch(err){setMessage((err as Error).message);}finally{setBusy(false);}
    }}>Exportar Excel gerencial</button></div>
    <QueryState loading={list.isFetching} error={list.error} retry={()=>void list.refetch()}/>
    {list.data?.records.length===0&&<p className="empty">Nenhum recebimento agendado para esta data.</p>}
    {!!list.data?.records.length&&<div className="table-wrap"><table><thead><tr>{["Ordem","Fornecedor","Check-in","Situação","Conferente","Ação"].map(t=><th key={t}>{t}</th>)}</tr></thead>
    <tbody>{list.data.records.map(r=><tr key={r.id}><td>{r.sequence}</td><td>{r.supplier}</td><td>{r.check_in??"—"}</td><td>{labels[r.status]}</td><td>{r.checker??"—"}</td><td>
      {identity?.role!=="viewer"&&<button disabled={!!editor} onClick={()=>open(r)}>Editar</button>}</td></tr>)}</tbody></table></div>}
    <div className="actions"><button disabled={!offset||!!editor} onClick={()=>setOffset(offset-100)}>Anterior</button>
      <button disabled={list.data?.next==null||!!editor} onClick={()=>setOffset(list.data!.next!)}>Próxima</button></div>
  </>;
}
