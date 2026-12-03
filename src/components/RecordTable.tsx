import {StatusWorkbook} from "./StatusWorkbook";
import { DivergenceDocument } from "./DivergenceDocument";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { FinancialReview } from "./FinancialReview";
import { TicketHistory } from "./TicketHistory";
import { money } from "../domain/money";
import { statuses, statusLabel, pending, type Occurrence, type Preview } from "../domain/types";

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
  function closeDetails() {
    setOpen("");
    requestAnimationFrame(() => opener.current?.focus());
  }
  if (!records.length)
    return <p className="empty">Nenhum chamado encontrado.</p>;

  return (
    <div
      className="table-wrap"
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
            <th scope="col">Itens</th>
            {sidePanel && <th scope="col" className="money">Valor por item</th>}
          </tr>
        </thead>
        <tbody>
          {records.map((record) => {
            const key = JSON.stringify([record.destination, record.code]);
            const expanded = key === open;
            const classification = classifications?.find(c=>c.code===record.code&&c.destination===record.destination)?.state;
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
                  <td>{record.reason || "—"}</td>
                  <td>{record.included_at || "—"}</td>
                  <td>{record.received_at || "—"}</td>
                  <td>
                    <span className="status" data-tone={pending.has(record.status) ? "pending" : record.status === "APROVADO" ? "approved" : "closed"}>{statusLabel(record.status)}</span>
                    {record.official_status && <small>Oficial: {statusLabel(record.official_status)}</small>}
                    {record.is_test && <small>Teste</small>}
                    {record.due_at && (
                      <small>
                        Prazo {record.due_at.split("-").reverse().join("/")}
                        {record.deadline_passed ? " · prazo decorrido" : ""}
                      </small>
                    )}
                  </td>
                  <td>{record.items.length}</td>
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
                        {onEdit && (
                          <div className="inline-form">
                            <label>
                              Motivo na prévia
                              <input
                                maxLength={200}
                                value={record.reason}
                                onChange={(event) =>
                                  onEdit({
                                    ...record,
                                    reason: event.target.value,
                                  })
                                }
                              />
                            </label>
                            <label>
                              Status na prévia
                              <select
                                value={record.status}
                                onChange={(event) =>
                                  onEdit({
                                    ...record,
                                    status: event.target.value,
                                  })
                                }
                              >
                                {[...new Set([record.status, ...statuses])].map(
                                  (status) => (
                                    <option key={status}>{status}</option>
                                  ),
                                )}
                              </select>
                            </label>
                          </div>
                        )}

                        {onNativeEdit && record.revision && <button onClick={()=>onNativeEdit(record)}>Editar chamado</button>}
                        {sidePanel && onStatus && record.source !== "native" && <StatusWorkbook record={record}/>}
                        {sidePanel && onStatus && <DivergenceDocument record={record}/>}
                        {onStatus && (
                          <StatusForm record={record} save={onStatus} />
                        )}
                        <p className="muted">Acompanhamento: {statusLabel(record.status)} · Status oficial: {record.official_status?statusLabel(record.official_status):"Sem evidência registrada"}</p>
                        <ul>
                          {record.items.map((item, index) => (
                            <li key={index}>
                              {item.code} · {item.description} · {item.quantity}{" "}
                              {item.package} · <span className="money">{item.total == null ? <em>Sem valor</em> : money(item.total)}</span>
                              {item.official_approval && <small>Decisão oficial do produto: {statusLabel(item.official_approval)}</small>}
                              {item.unit_value != null && (
                                <small>
                                  Valor unitário {money(item.unit_value)}
                                </small>
                              )}
                            </li>
                          ))}
                        </ul>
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
  return (
    <form
      className="inline-form"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        try {
          await save(record, status);
          setStatus("");
        } catch (caught) {
          setError((caught as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label htmlFor="new-status">Novo status</label>
      <select
        id="new-status"
        value={status}
        onChange={(event) => setStatus(event.target.value)}
      >
        <option value="">Selecione</option>
        {statuses
          .filter((value) => value !== record.status)
          .map((value) => (
            <option key={value} value={value}>{statusLabel(value)}</option>
          ))}
      </select>
      <button disabled={!status || busy}>Salvar status</button>
      {error && (
        <span role="alert" className="error">
          {error}
        </span>
      )}
    </form>
  );
}
