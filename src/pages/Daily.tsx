import {useState, useRef} from "react";
import {useQuery, useQueryClient} from "@tanstack/react-query";
import {useWorkspace} from "../hooks/workspace";
import {useDebouncedValue} from "../hooks/useDebouncedValue";
import type {Receipt, ReceiptInput, ReceiptFilters} from "../domain/types";
import {QueryState} from "../components/QueryState";

export const receiptLabels:Record<ReceiptInput["status"],string>={AGUARDANDO:"Aguardando",RECEBIDO:"Recebido",NAO_RECEBIDO:"Não recebido",CANCELADO:"Cancelado"};
const optional = [
  ["scheduled_time","Horário programado","time"],["check_in","Check-in","time"],["conference_started","Início da conferência","time"],
  ["finished","Conclusão","time"],["checker","Conferente","text"],
  ["category","Categoria","text"],["delay_reason","Motivo do atraso","text"],["reason","Motivo do não recebimento, cancelamento ou reabertura","text"],
  ["notes","Observação","text"],["ticket","Código do chamado vinculado","text"],
] as const;

export default function Daily(){
  const {identity,remote}=useWorkspace();
  const client=useQueryClient();
  const [store,setStore]=useState(identity?.stores[0]??"");
  const [day,setDay]=useState(()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Recife"}).format(new Date()));
  const [from,setFrom]=useState("");
  const [supplier,setSupplier]=useState("");
  const [checker,setChecker]=useState("");
  const supplierSearch=useDebouncedValue(supplier,300), checkerSearch=useDebouncedValue(checker,300);
  const filters:ReceiptFilters={...(from?{from_day:from}:{}),supplier:supplierSearch,checker:checkerSearch};
  const validPeriod=!!day&&(!from||(from<=day&&(Date.parse(day)-Date.parse(from))/86400000<=92));
  const [offset,setOffset]=useState(0);
  const [editor,setEditor]=useState<Receipt|"new"|null>(null);
  const [history,setHistory]=useState<Receipt|null>(null);
  const [historyOffset,setHistoryOffset]=useState(0);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const attempt=useRef({key:"",payload:""});
  const stores=useQuery({queryKey:["stores"],queryFn:({signal})=>remote!.stores(signal)});
  const list=useQuery({queryKey:["receipts",store,day,filters,offset],enabled:!!store&&validPeriod,queryFn:({signal})=>remote!.receipts(store,day,offset,signal,filters)});
  const audit=useQuery({queryKey:["receipt-history",store,history?.id,historyOffset],enabled:!!history,queryFn:({signal})=>remote!.receiptHistory(history!.id,store,historyOffset,signal)});
  const current=editor && editor!=="new" ? editor : undefined;
  function open(row:Receipt|"new"){attempt.current={key:"",payload:""};setMessage("");setError("");setHistory(null);setEditor(row);}
  function filterChange(){setOffset(0);setHistory(null);setMessage("");setError("");}
  return <>
    <div className="page-heading"><h1>Recebimento diário</h1>{identity?.role!=="viewer"&&<button className="primary" disabled={!!editor||!store||!day} onClick={()=>open("new")}>Agendar recebimento</button>}</div>
    <fieldset className="filter-grid" disabled={!!editor}><label>Loja<select value={store} onChange={e=>{setStore(e.target.value);filterChange();}}>
      {identity?.stores.map(code=><option key={code} value={code}>{stores.data?.find(s=>s.code===code)?.name??code}</option>)}</select></label>
      <label>Data inicial (opcional)<input type="date" value={from} max={day} onChange={e=>{setFrom(e.target.value);filterChange();}}/></label>
      <label>Data da fila / final<input type="date" value={day} onChange={e=>{setDay(e.target.value);filterChange();}}/></label>
      <label>Filtrar fornecedor<input value={supplier} maxLength={200} onChange={e=>{setSupplier(e.target.value);filterChange();}}/></label>
      <label>Filtrar conferente<input value={checker} maxLength={200} onChange={e=>{setChecker(e.target.value);filterChange();}}/></label>
    </fieldset>
    {!validPeriod&&<p role="alert" className="error">Selecione um período válido de até 93 dias.</p>}
    {list.data?.counts&&<dl className="metrics" aria-label="Indicadores de recebimento">
      {Object.entries(receiptLabels).map(([key,label])=><div key={key}><dt>{label}</dt><dd>{list.data.counts[key as ReceiptInput["status"]]}</dd></div>)}
    </dl>}
    {editor&&<form key={current?.id??"new"} className="panel stack" onSubmit={async e=>{
      e.preventDefault();if(busy)return;
      const f=new FormData(e.currentTarget);
      const data:ReceiptInput={...Object.fromEntries(optional.map(([field])=>[field,String(f.get(field)??"").trim()||null])) as Pick<ReceiptInput,typeof optional[number][0]>,
        store, day:String(f.get("receipt_day")), supplier:String(f.get("supplier")), sequence:Number(f.get("sequence")),status:f.get("status") as ReceiptInput["status"]};
      const payload=JSON.stringify(data);
      if(attempt.current.payload!==payload)attempt.current={key:crypto.randomUUID(),payload};
      setBusy(true);setMessage("");setError("");
      try{await remote!.saveReceipt(data,attempt.current.key,current);await Promise.all([client.invalidateQueries({queryKey:["receipts"]}),client.invalidateQueries({queryKey:["receipt-history"]})]);setEditor(null);setMessage("Recebimento salvo.");}
      catch(err){setError((err as Error).message);}finally{setBusy(false);}
    }}>
      <h2>{current?"Editar recebimento":"Novo recebimento"}</h2><fieldset className="filter-grid" disabled={busy}>
      <label>Data do recebimento<input name="receipt_day" type="date" required defaultValue={current?.day??day}/></label>
      <label>Fornecedor<input name="supplier" required maxLength={200} defaultValue={current?.supplier}/></label>
      <label>Ordem<input name="sequence" type="number" min="1" max="100000" required defaultValue={current?.sequence}/></label>
      <label>Situação<select aria-label="Situação" name="status" defaultValue={current?.status}>{Object.entries(receiptLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      {optional.map(([field,label,type])=><label key={field}>{label}<input name={field} type={type} maxLength={field==="notes"?1000:field==="reason"||field==="delay_reason"?500:field==="ticket"?40:200} defaultValue={current?.[field]??""}/></label>)}</fieldset>
      <div className="actions"><button className="primary" disabled={busy}>Salvar recebimento</button><button type="button" disabled={busy} onClick={()=>{setEditor(null);setError("");}}>Cancelar edição</button></div>
    </form>}
    {message&&<p role="status" className="notice">{message}</p>}{error&&<p role="alert" className="error">{error}</p>}
    <div className="actions"><button disabled={busy||!store||!validPeriod} onClick={async()=>{
      setBusy(true);setError("");try{const blob=await remote!.dailyExport(store,day,filters);const url=URL.createObjectURL(blob);
        const a=document.createElement("a");a.href=url;a.download="recebimento-gerencial-"+day+".xlsx";a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
      }catch(err){setError((err as Error).message);}finally{setBusy(false);}
    }}>Exportar Excel gerencial</button></div>
    <QueryState loading={list.isFetching} error={list.error} retry={()=>void list.refetch()}/>
    {list.data?.records.length===0&&<p className="empty">Nenhum recebimento encontrado neste período.</p>}
    {!!list.data?.records.length&&<div className="table-wrap" role="region" aria-label="Fila de recebimentos" tabIndex={0}><table><thead><tr>{["Data","Ordem","Fornecedor","Programado","Check-in","Início","Conclusão","Situação","Conferente","Ação"].map(t=><th key={t} scope="col">{t}</th>)}</tr></thead>
    <tbody>{list.data.records.map(r=><tr key={r.id}><td>{r.day}</td><td>{r.sequence}</td><td>{r.supplier}</td><td>{r.scheduled_time??"—"}</td><td>{r.check_in??"—"}</td><td>{r.conference_started??"—"}</td><td>{r.finished??"—"}</td><td>{receiptLabels[r.status]}</td><td>{r.checker??"—"}</td><td>
      <button disabled={!!editor} onClick={()=>{setHistory(r);setHistoryOffset(0);}}>Histórico</button>
      {identity?.role!=="viewer"&&<button disabled={!!editor} onClick={()=>open(r)}>Editar</button>}</td></tr>)}</tbody></table></div>}
    <div className="actions"><button disabled={!offset||!!editor} onClick={()=>setOffset(offset-100)}>Anterior</button>
      <button disabled={list.data?.next==null||!!editor} onClick={()=>setOffset(list.data!.next!)}>Próxima</button></div>
    {history&&<section className="panel stack" aria-label="Histórico do recebimento"><div className="page-heading"><h2>Histórico: {history.supplier}</h2><button onClick={()=>setHistory(null)}>Fechar histórico</button></div>
      <QueryState loading={audit.isFetching} error={audit.error} retry={()=>void audit.refetch()}/>
      {audit.data?.events.map((event,i)=><details key={event.at+"-"+i}><summary>{new Date(event.at).toLocaleString("pt-BR")} · {event.previous?receiptLabels[event.previous.status]+" → ":""}{receiptLabels[event.current.status]}</summary>
      <p>Responsável: {event.actor}</p><dl>{Object.entries(event.current).filter(([key,value])=>key!=="id"&&value!==event.previous?.[key as keyof Receipt]).map(([key,value])=><div key={key}><dt>{key==="status"?"Situação":optional.find(field=>field[0]===key)?.[1]??({day:"Data",supplier:"Fornecedor",store:"Loja",sequence:"Ordem",revision:"Revisão"} as Record<string,string>)[key]??key}</dt><dd>{event.previous?String(event.previous[key as keyof Receipt]??"—")+" → ":""}{String(value??"—")}</dd></div>)}</dl></details>)}
      <div className="actions"><button disabled={!historyOffset} onClick={()=>setHistoryOffset(historyOffset-100)}>Anterior histórico</button><button disabled={audit.data?.next==null} onClick={()=>setHistoryOffset(audit.data!.next!)}>Próximo histórico</button></div>
    </section>}
  </>;
}
