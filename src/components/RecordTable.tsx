import {StatusWorkbook} from "./StatusWorkbook";
import { DivergenceDocument } from "./DivergenceDocument";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FinancialReview } from "./FinancialReview";
import { TicketHistory } from "./TicketHistory";
import { money } from "../domain/money";
import { StatusBadge } from "./StatusBadge";
import { statuses, statusLabel, type Occurrence, type Preview } from "../domain/types";

export function RecordTable({
  records,
  onStatus,
  onEdit,
  onNativeEdit,
  classifications,
  showHistory = false,
  sidePanel = false,
  storeNames = {},
}: {
  records: Occurrence[];
  onStatus?: (record: Occurrence, status: string) => Promise<void>;
  onEdit?: (record: Occurrence) => void;
  onNativeEdit?: (record: Occurrence) => void;
  classifications?: Preview["classifications"];
  showHistory?: boolean;
  sidePanel?: boolean;
  storeNames?: Record<string, string>;
}) {
  const [open, setOpen] = useState("");
  const opener = useRef<HTMLButtonElement>(null);
  const classificationByKey=useMemo(()=>new Map(classifications?.map(c=>[JSON.stringify([c.destination,c.code]),c.state])),[classifications]);
  function closeDetails() {
    setOpen("");
    requestAnimationFrame(() => opener.current?.focus());
  }
  if (!records.length)
    return <p className="empty">Nenhum chamado encontrado.</p>;

  return (
    <div
      className={"table-wrap operational-records"+(onEdit?" editable-records":"")}
      role="region"
      aria-label="Tabela de chamados"
      tabIndex={0}
    >
      <table>
        <thead>
          <tr>
            <th scope="col">Chamado</th>
            <th scope="col">Loja e carga</th>
            <th scope="col">Motivo</th>
            <th scope="col">Inclusão</th>
            <th scope="col">Recebimento</th>
            <th scope="col">Status</th>
            <th scope="col" className="numeric">Itens</th>
            {sidePanel && <th scope="col" className="money">Valor por item</th>}
          </tr>
        </thead>
        <tbody>
          {records.map((record) => {
            const key = JSON.stringify([record.destination, record.code]);
            const expanded = key === open;
            const classification = classificationByKey.get(key);
            return (
              <Fragment key={key}>
                <tr className={sidePanel ? "selectable-row" : undefined} onClick={sidePanel ? event => {
                  if (event.target instanceof Element && !event.target.closest("button,a,input,select") && !window.getSelection()?.toString()) {
                    event.currentTarget.querySelector<HTMLButtonElement>(".link-button")?.click();
                  }
                } : undefined}>
                  <td>
                    <button
                      className="link-button"
                      aria-expanded={expanded}
                      aria-haspopup={sidePanel ? "dialog" : undefined}
                      onClick={event => { opener.current = event.currentTarget; setOpen(expanded ? "" : key); }}
                    >
                      {record.external_code || (record.revision ? 'RM ' + record.code.slice(-10) : record.code)}
                    </button>
                    {classification && <small className={"import-state "+classification}>{({new:"Novo",updated:"Alteração",unchanged:"Sem alterações",conflicts:"Conflito"})[classification]}</small>}
                  </td>
                  <td>
                    {storeNames[record.destination] ?? record.destination}
                    <small>{record.load || "—"}</small>
                  </td>
                  <td>{onEdit ? <input aria-label={"Motivo "+record.code} maxLength={200} value={record.reason} onChange={e=>onEdit({...record,reason:e.target.value})}/> : record.reason || "—"}</td>
                  <td className="date-cell">{record.included_at || "—"}</td>
                  <td className="date-cell">{record.received_at || "—"}</td>
                  <td>
                    {onEdit ? <select aria-label={"Status "+record.code} value={record.status} onChange={e=>onEdit({...record,status:e.target.value})}>{[...new Set([record.status,...statuses])].map(status=><option key={status} value={status}>{statusLabel(status)}</option>)}</select> : <StatusBadge status={record.status}/>}
                    {record.official_status && <small>Oficial: {statusLabel(record.official_status)}</small>}
                    {record.is_test && <small>Teste</small>}
                    {record.due_at && (
                      <small className={record.deadline_passed?"priority-overdue":undefined}>
                        Prazo {record.due_at.split("-").reverse().join("/")}
                        {record.deadline_passed ? " · atrasado" : ""}
                      </small>
                    )}
                  </td>
                  <td className="numeric">{record.items.length}</td>
                  {sidePanel && <td className="money">{record.items.map((item,index) =>
                    <div key={index}>{item.total == null ? <em>Sem valor</em> : money(item.total)}</div>)}</td>}
                </tr>
                {expanded && (
                  <tr>
                    <td colSpan={sidePanel ? 8 : 7}>
                      <RecordDetails title={record.external_code || (record.revision ? "RM " + record.code.slice(-10) : record.code)}
                        sidePanel={sidePanel} close={closeDetails}>
                        <p>
                          {record.generation_invoice && <>NF de geração {record.generation_invoice} · </>}
                          Origem {record.origin || "—"} · BDV{" "}
                          {record.bdv || "—"} · Notas{" "}
                          {record.invoices
                            ?.map(
                              (invoice) =>
                                invoice.number + "/" + invoice.series,
                            )
                            .join(", ") || "—"}
                        </p>
                        {onNativeEdit && record.revision && <button onClick={()=>onNativeEdit(record)}>Editar chamado</button>}
                        {sidePanel && onStatus && record.source !== "native" && <StatusWorkbook record={record}/>}
                        {sidePanel && onStatus && <DivergenceDocument record={record}/>}
                        {onStatus && (
                          <StatusForm record={record} save={onStatus} />
                        )}
                        <p className="muted">Acompanhamento: {statusLabel(record.status)} · Status oficial: {record.official_status?statusLabel(record.official_status):"Sem evidência registrada"}</p>
                        <div className="table-wrap entry-table detail-items" role="region" aria-label="Produtos do chamado" tabIndex={0}><table><thead><tr><th scope="col">Produto</th><th scope="col">Embalagem</th><th scope="col" className="numeric">Quantidade</th><th scope="col" className="numeric">Valor total</th><th scope="col">Aprovação</th></tr></thead><tbody>
                        {record.items.map((item,index)=><tr key={index}><td><span className="identifier">{item.code}</span> · {item.description}</td><td>{item.package}</td>
                        <td className="numeric">{onEdit?<input aria-label={"Quantidade "+item.code} inputMode="decimal" value={item.quantity} onChange={e=>onEdit({...record,items:record.items.map((p,i)=>i===index?{...p,quantity:e.target.value.replace(",",".")}:p)})}/>:item.quantity}</td>
                        <td className="numeric">{onEdit?<input aria-label={"Valor total "+item.code} inputMode="decimal" value={item.total??""} onChange={e=>onEdit({...record,items:record.items.map((p,i)=>i===index?{...p,total:e.target.value===""?null:e.target.value.replace(",",".")}:p)})}/>:<span className="money">{item.total==null?<em>Sem valor</em>:money(item.total)}</span>}{item.unit_value!=null&&<small>Unitário {money(item.unit_value)}</small>}</td><td>{item.official_approval?<StatusBadge status={item.official_approval}/>:"—"}</td></tr>)}
                        </tbody></table></div>
                        {showHistory && <><FinancialReview key={"finance"+key} record={record}/><TicketHistory key={key} record={record}/></>}
                      </RecordDetails>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function RecordDetails({title, sidePanel, close, children}: {title:string; sidePanel:boolean; close:()=>void; children:ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  if (!sidePanel) return <div className="record-details">{children}</div>;
  return <dialog ref={ref} aria-label={`Chamado ${title}`} className="record-drawer" onCancel={event => {
    event.preventDefault(); close();
  }}>
    <div className="page-heading"><h2>Chamado {title}</h2><button onClick={close}>Fechar</button></div>
    <div className="record-details">{children}</div>
  </dialog>;
}

function StatusForm({
  record,
  save,
}: {
  record: Occurrence;
  save: NonNullable<Parameters<typeof RecordTable>[0]["onStatus"]>;
}) {
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saving=useRef(false);
  const [notice,setNotice]=useState("");
  return (
    <form
      className="inline-form"
      onSubmit={async (event) => {
        event.preventDefault();
        if(saving.current||!status)return;
        saving.current=true;setBusy(true);
        setError("");setNotice("");
        try {
          await save(record, status);
          setStatus("");setNotice("Status atualizado.");
        } catch (caught) {
          setError((caught as Error).message);
        } finally {
          saving.current=false;setBusy(false);
        }
      }}
    >
      <label htmlFor="new-status">Novo status</label>
      <select
        id="new-status"
        disabled={busy}
        value={status}
        onChange={(event) => {setStatus(event.target.value);setNotice("");setError("");}}
      >
        <option value="">Selecione</option>
        {statuses
          .filter((value) => value !== record.status)
          .map((value) => (
            <option key={value} value={value}>{statusLabel(value)}</option>
          ))}
      </select>
      <button disabled={!status || busy}>{busy?"Salvando…":"Salvar status"}</button>
      {notice&&<span role="status" className="notice inline-feedback">{notice}</span>}
      {error && (
        <span role="alert" className="error">
          {error}
        </span>
      )}
    </form>
  );
}
