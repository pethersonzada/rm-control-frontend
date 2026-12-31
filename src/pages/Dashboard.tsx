import { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { StatusBadge } from "../components/StatusBadge";
import { QueryState } from "../components/QueryState";
import { pending, queueLabels, type Filters, type Queue } from "../domain/types";
import { money } from "../domain/money";
import { useWorkspace } from "../hooks/workspace";
import { demoRecords, demoSummary } from "../services/demo";
import { demo } from "../services/api";

const FinanceChart = lazy(() => import("../components/FinanceChart"));

const oldest: Filters = {
  queue: "oldest", search: "", status: "", store: "", reason: "",
  order: "code_asc", date_field: "received", from_date: "", to_date: "", include_tests: false,
};

export function Dashboard({store}: {store:string}) {
  const { remote,identity } = useWorkspace();
  const receiptStore=store||(identity?.stores.length===1?identity.stores[0]:"");
  const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Recife"}).format(new Date());
  const receipts=useQuery({queryKey:["receipts","dashboard",receiptStore,today],enabled:!demo&&!!remote&&!!receiptStore,queryFn:({signal})=>remote!.receipts(receiptStore,today,0,signal)});
  const [selected,setSelected] = useState<Queue>("oldest");
  const stores = useQuery({queryKey:["stores"], enabled:Boolean(remote), queryFn:({signal}) => remote!.stores(signal)});
  const location = (params: {fila?: Queue; buscar?: string; loja?: string}) => {
    const query = new URLSearchParams(params);
    if (store && !params.loja) query.set("loja",store);
    return "/chamados?" + query.toString();
  };
  const query = useQuery({
    queryKey: ["summary", store],
    queryFn: ({ signal }) =>
      remote ? remote.summary(signal, store) : Promise.resolve(demoSummary(store)),
  });
  const summary = query.data;
  const queue = useQuery({
    queryKey: ["dashboard-queue", store, selected],
    queryFn: ({signal}) => remote ? remote.records({...oldest, store, queue:selected}, 0, signal) : Promise.resolve(demoRecords({...oldest, store, queue:selected}, 0)),
  });
  const visibleRecords = selected === "oldest" ? queue.data?.records.slice(0,5) : queue.data?.records;
  const pendingCount = Object.entries(summary?.status_counts ?? {}).reduce(
    (sum, [status, count]) => pending.has(status) ? sum + count : sum, 0,
  );
  const links: [Queue, number | string][] = [
    ["pending", pendingCount],
    ["oldest", Math.min(pendingCount, 5)],
    ...(summary?.deadline_counts ? [["overdue", summary.deadline_counts.overdue] as const] : []).map(([key, value]): [Queue, number] => [key, value]),
    ["missing", summary?.tickets_without_value ?? "Ver"],
  ];
  return (
    <>
      <div className="page-heading">
        <h1>Hoje</h1>

      </div>
      <QueryState
        loading={query.isPending}
        error={query.error}
        retry={() => void query.refetch()}
      />
      {summary && (
        <>
          <section className="dashboard-operation stack" aria-label="Operação">
            <div className="today-links">
              {links.map(([key, value]) => (
                <Link key={key} aria-current={selected === key ? "true" : undefined} to={location({fila:key})} onClick={event => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {event.preventDefault(); setSelected(key);} }}>
                  <span>{queueLabels[key]}</span><strong>{value}</strong>
                </Link>
              ))}
            </div>
            <section className="panel stack">
              <div className="page-heading">
                <h2>Fila prioritária</h2>
                <Link to={location({fila:selected})}>Ver lista completa</Link>
              </div>
              <QueryState loading={queue.isPending} error={queue.error} retry={() => void queue.refetch()} />
              {queue.data && (queue.data.records.length === 0 ? (
                <p>Nenhum chamado neste filtro. <Link to="/chamados">Consultar chamados</Link></p>
              ) : (
                <div className="queue-scroll" role="region" aria-label="Fila prioritária" tabIndex={0}><table className="today-table">
                  <thead><tr><th scope="col">Chamado</th><th scope="col">Loja</th><th scope="col">Status</th><th scope="col">Recebimento</th></tr></thead>
                  <tbody>{visibleRecords?.map(record => (
                    <tr key={JSON.stringify([record.destination, record.code])}>
                      <td><Link to={location({buscar:record.external_code || record.code, loja:record.destination})}>
                        {record.external_code || (record.revision ? "RM " + record.code.slice(-10) : record.code)}
                      </Link></td>
                      <td>{stores.data?.find(option => option.code === record.destination)?.name ?? record.destination}</td>
                      <td><StatusBadge status={record.status}/></td>
                      <td>{record.received_at ?? "Sem data"}</td>
                    </tr>
                  ))}</tbody>
                </table><small>{visibleRecords?.length} chamado(s) nesta página.</small></div>
              ))}
            </section>
            {remote && !summary.deadline_counts && <small>Calendário operacional sem configuração.</small>}
          </section>
          {!demo&&<section className="panel stack" aria-label="Recebimentos de hoje"><div className="page-heading"><h2>Recebimentos de hoje</h2><Link to="/recebimento">Abrir fila</Link></div>
            {!receiptStore?<p>Selecione uma loja para consultar os recebimentos.</p>:<><QueryState loading={receipts.isFetching} error={receipts.error} retry={()=>void receipts.refetch()}/>
            {receipts.data?.counts&&<dl className="metrics">{([["AGUARDANDO","Aguardando"],["RECEBIDO","Recebidos"],["NAO_RECEBIDO","Não recebidos"],["CANCELADO","Cancelados"]] as const).map(([key,label])=><div key={key}><dt>{label}</dt><dd>{receipts.data.counts[key]}</dd></div>)}</dl>}</>}
          </section>}
          <section className="panel stack dashboard-finance">
            <h2>Financeiro</h2>
            <dl className="metrics">
              {Object.entries(summary.totals_by_reason).map(
                ([reason, total]) => (
                  <div key={reason}>
                    <dt>{reason}</dt>
                    <dd>{money(total)}</dd>
                  </div>
                ),
              )}
              <div>
                <dt>Saldo informado</dt>
                <dd>{money(summary.net_reported)}</dd>
              </div>
              <div>
                <dt>Aprovado conferido</dt>
                <dd>{money(summary.approved)}</dd>{summary.financial_counts&&<small>{summary.financial_counts.approved} chamados informados</small>}
              </div>
              <div>
                <dt>Recuperado conferido</dt>
                <dd>{money(summary.recovered)}</dd>{summary.financial_counts&&<small>{summary.financial_counts.recovered} chamados informados</small>}
              </div>
              <div>
                <dt>Pendente conferido</dt>
                <dd>{money(summary.pending)}</dd>{summary.financial_counts&&<small>{summary.financial_counts.pending} chamados informados</small>}
              </div>
            </dl>
            <Suspense
              fallback={<div className="skeleton">Carregando gráfico…</div>}
            >
              <FinanceChart totals={summary.totals_by_reason} />
            </Suspense>
            <p className="muted">{summary.note}</p>
          </section>
        </>
      )}
    </>
  );
}
