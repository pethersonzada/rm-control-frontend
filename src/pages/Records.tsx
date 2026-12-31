import { consolidationBlocks, consolidationTsv } from "../domain/consolidation";
import { Link, useSearchParams } from "react-router-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { TicketForm } from "./Tickets";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RecordTable } from "../components/RecordTable";
import { QueryState } from "../components/QueryState";
import { downloadReport } from "../domain/report";
import { queueLabels, statusLabel, statuses, type Queue, type Filters, type Occurrence } from "../domain/types";
import { useWorkspace } from "../hooks/workspace";
import { demoRecords } from "../services/demo";

export function Records() {
  const { remote, identity } = useWorkspace();
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const requestedQueue = params.get("fila");
  const queue = requestedQueue && Object.hasOwn(queueLabels, requestedQueue) ? requestedQueue as Queue : undefined;
  const [search, setSearch] = useState(params.get("buscar") ?? "");
  const [editing, setEditing] = useState<Occurrence | null>(null);
  const delayed = useDebouncedValue(search,180);
  const searchPending=delayed!==search;
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [store, setStore] = useState(params.get("loja") ?? "");
  const [reason, setReason] = useState("");
  const [dateField, setDateField] = useState<Filters["date_field"]>("included");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [includeTests, setIncludeTests] = useState(false);
  const [cursors, setCursors] = useState([0]);
  const [ascending, setAscending] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState("");
  const filters: Filters = {
    queue,
    search: delayed.trim(),
    status,
    store,
    reason,
    date_field: dateField,
    from_date: from,
    to_date: to,
    include_tests: includeTests,
    order: ascending ? "code_asc" : "code_desc",
  };
  const invalidDates = Boolean(from && to && from > to);
  const cursor = cursors.at(-1) || 0;
  const [exportController, setExportController] =
    useState<AbortController | null>(null);
  useEffect(() => () => exportController?.abort(), [exportController]);
  const query = useQuery({
    queryKey: ["records", filters, cursor],
    enabled: !invalidDates && !searchPending,
    queryFn: ({ signal }) =>
      remote
        ? remote.records(filters, cursor, signal)
        : Promise.resolve(demoRecords(filters, cursor)),
  });
  const stores = useQuery({queryKey:["stores"], enabled:Boolean(remote), queryFn:({signal}) => remote!.stores(signal)});
  const names = useMemo(()=>Object.fromEntries((stores.data ?? []).map(store => [store.code, store.name])),[stores.data]);
  const data = query.data?.records || [];
  const [copyBlock,setCopyBlock] = useState<keyof typeof consolidationBlocks>("A:D");
  const searchBox = useRef<HTMLInputElement>(null);
  const saveStatus=useCallback(async (record:Occurrence,target:string)=>{
    if(!remote) return;
    await remote.status(record,target);
    await Promise.all(["records","summary","dashboard-queue","ticket-history"].map(key=>client.invalidateQueries({queryKey:[key]})));
  },[remote,client]);
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.key === "/" && !event.repeat && !event.isComposing && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.altKey &&
          !(event.target instanceof HTMLElement && event.target.closest("input,textarea,select,[contenteditable],dialog") || document.querySelector("dialog[open]"))) {
        event.preventDefault();
        searchBox.current?.focus();
      }
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  const advancedFilters: [string, () => void][] = [
    [search, () => setSearch("")], [statusLabel(status), () => setStatus("")],
    [names[store] || store, () => setStore("")], [reason, () => setReason("")],
    [from && "De " + from, () => setFrom("")], [to && "Até " + to, () => setTo("")],
    [includeTests ? "Inclui chamados de teste" : "", () => setIncludeTests(false)],
  ];
  const hasFilters = Boolean(queue || search || status || store || reason || from || to || includeTests || !ascending || dateField !== "included");
  function clearFilters() {
    setSearch("");setStatus("");setStore("");setReason("");setFrom("");setTo("");
    setDateField("included");setIncludeTests(false);setAscending(true);setCursors([0]);
    setParams({}, {replace:true});
  }
  async function exportCsv() {
    if(exporting||searchPending||invalidDates)return;
    setError("");setNotice("");
    setExporting(true);
    const controller = new AbortController();
    setExportController(controller);
    try {
      if (!remote) {
        downloadReport(demoRecords(filters, 0).records);
        return;
      }
      const all: Occurrence[] = [];
      let next: number | null = 0;
      const visited=new Set<number>();
      while (next !== null) {
        if(visited.has(next))throw new Error("Paginação inconsistente. Aplique filtros e tente novamente.");
        visited.add(next);
        const page = await remote.records(filters, next, controller.signal);
        all.push(...page.records);
        if (all.length > 10_000)
          throw new Error(
            "A exportação aceita até 10 mil chamados. Aplique mais filtros.",
          );
        next = page.next_cursor;
      }
      if (!controller.signal.aborted) downloadReport(all);
    } catch (caught) {
      if (!controller.signal.aborted) setError((caught as Error).message);
    } finally {
      setExporting(false);
      setExportController(null);
    }
  }

  async function exportXlsx() {
    if (!remote || exporting || searchPending || invalidDates) return;
    setError("");setNotice(""); setExporting(true);
    const controller = new AbortController(); setExportController(controller);
    try {
      const blob = await remote.exportWorkbook(filters, controller.signal);
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href=url; a.download="rm-control-chamados.xlsx"; a.click();
      window.setTimeout(()=>URL.revokeObjectURL(url),1000);
    } catch(caught) { if(!controller.signal.aborted)setError((caught as Error).message); }
    finally {setExporting(false);setExportController(null);}
  }
  if (editing) return <TicketForm record={editing} onCancel={()=>setEditing(null)}/>;
  return (
    <>
      <div className="page-heading"><h1>Chamados</h1>{identity?.role!=="viewer"&&<Link className="primary" to="/importar">+ Novo chamado / Importar</Link>}</div>
      <section className="stack operation-list" aria-label="Consulta de chamados">
        {queue && <div className="actions"><strong>{queueLabels[queue]}</strong><button type="button" onClick={() => {
          params.delete("fila");
          setParams(params);
          setCursors([0]);
        }}>Remover filtro da fila</button></div>}
        <div className="quick-filters" aria-label="Filtros rápidos">{[["","Todos"],["AGU. ANALISE","Aguardando análise"],["EM ANALISE","Em análise"],["AGU. CONFERENCIA LOJA","Conferência"],["FINALIZADO","Finalizados"],["REPROVADO","Reprovados"]].map(([value,label])=><button type="button" key={value} aria-pressed={status===value&&!queue} onClick={()=>{setStatus(value);setCursors([0]);if(queue){const next=new URLSearchParams(params);next.delete("fila");if(value)next.set("status",value);else next.delete("status");setParams(next);}}}>{label}</button>)}</div>
        <div className="filter-grid record-filters">
          <label className="search-field">
            <span>Pesquisar <kbd aria-hidden="true">/</kbd></span>
            <input
              ref={searchBox} aria-label="Pesquisar" aria-keyshortcuts="/"
              value={search}
              maxLength={100}
              placeholder="Chamado, carga ou PLU"
              onChange={(event) => {
                setCursors([0]);
                setSearch(event.target.value);
              }}
            />
          </label>
          <label>
            Status
            <select aria-label="Status"
              value={status}
              onChange={(event) => {
                setCursors([0]);
                setStatus(event.target.value);
              }}
            >
              <option value="">Todos</option>
              {statuses.map((item) => (
                <option key={item} value={item}>{statusLabel(item)}</option>
              ))}
            </select>
          </label>
          {identity && (
            <label>
              Loja
              <select
                value={store}
                onChange={(event) => {
                  setCursors([0]);
                  setStore(event.target.value);
                }}
              >
                <option value="">Todas do meu perfil</option>
                {identity.stores.map((item) => (
                  <option key={item} value={item}>{names[item] ?? item}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Ordem
            <select
              value={ascending ? "ascending" : "descending"}
              onChange={(event) => {
                setCursors([0]);
                setAscending(event.target.value === "ascending");
              }}
            >
              <option value="ascending">Chamado crescente</option>
              <option value="descending">Chamado decrescente</option>
            </select>
          </label>
        </div>
        {advancedFilters.some(([label]) => label) && <ul className="active-filters" aria-label="Filtros avançados ativos">
          {advancedFilters.map(([label,remove], index) => label && <li key={index}><button aria-label={"Remover filtro " + label} onClick={() => { remove(); setCursors([0]); }}>{label} ×</button></li>)}
        </ul>}
        {hasFilters && <div className="actions"><button type="button" onClick={clearFilters}>Limpar filtros</button></div>}
        <details className="additional-filters"><summary>Mais filtros</summary><div className="filter-grid">
          <label>
            Motivo
            <select
              value={reason}
              onChange={(event) => {
                setCursors([0]);
                setReason(event.target.value);
              }}
            >
              <option value="">Todos</option>
              {["FALTA", "SOBRA", "AVARIA"].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label>
            Data de referência
            <select
              value={dateField}
              onChange={(event) => {
                setCursors([0]);
                setDateField(event.target.value as Filters["date_field"]);
              }}
            >
              <option value="included">Inclusão</option>
              <option value="received">Recebimento</option>
            </select>
          </label>
          <label>
            De
            <input
              type="date"
              value={from}
              onChange={(event) => {
                setCursors([0]);
                setFrom(event.target.value);
              }}
            />
          </label>
          <label>
            Até
            <input
              type="date"
              value={to}
              onChange={(event) => {
                setCursors([0]);
                setTo(event.target.value);
              }}
            />
          </label>
        </div>
        {identity && (
          <label className="checkbox">
            <input
              type="checkbox"
              checked={includeTests}
              onChange={(event) => {
                setCursors([0]);
                setIncludeTests(event.target.checked);
              }}
            />{" "}
            Incluir chamados de teste
          </label>
        )}
        </details>
        {invalidDates && (
          <p className="error" role="alert">
            A data inicial precisa ser anterior ou igual à final.
          </p>
        )}
        <details className="secondary-tools"><summary>Exportações complementares</summary><div className="actions">
          {remote && <button className="secondary" aria-label="Gerar planilha Excel" disabled={invalidDates||searchPending||exporting} onClick={()=>void exportXlsx()}>Exportar Excel (.xlsx)</button>}
          <button
            className="secondary"
            onClick={() => void exportCsv()}
            disabled={invalidDates || searchPending || !query.data || exporting}
          >
            {exporting ? "Exportando…" : "Exportar CSV"}
          </button>
          {exporting && <button type="button" onClick={()=>exportController?.abort()}>Cancelar exportação</button>}
        </div>
        <details><summary>Copiar produtos desta página para a consolidação</summary>
          <label>Colunas de destino<select value={copyBlock} onChange={e => setCopyBlock(e.target.value as keyof typeof consolidationBlocks)}>
            {Object.entries(consolidationBlocks).map(([key,label]) => <option key={key} value={key}>{key} · {label}</option>)}
          </select></label>
          <p>Confira a linha inicial no Excel. Cada produto ocupa uma linha, na ordem da consulta.</p>
          <button disabled={!data.some(record => record.items.length) || query.isFetching || searchPending || invalidDates}
            onClick={async () => {setError("");setNotice("");try { await navigator.clipboard.writeText(consolidationTsv(data,copyBlock)); setNotice("Produtos copiados para o Excel."); }
              catch { setError("Falha ao copiar. Confira a permissão da área de transferência."); }}}>Copiar bloco {copyBlock}</button>
        </details>
        </details>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="notice">
            {notice}
          </p>
        )}
        <QueryState
          loading={!invalidDates && (query.isPending||searchPending)}
          error={query.error}
          retry={() => void query.refetch()}
        />
        {query.data && !searchPending && !invalidDates && (
          <>
            <div className="queue-meta"><p>{data.length} chamado(s) nesta página.</p>{query.isFetching&&<span className="muted">Atualizando…</span>}</div>
            <RecordTable
              records={data}
              showHistory={Boolean(remote)}
              sidePanel
              storeNames={names}
              onNativeEdit={remote && identity?.role !== "viewer" ? setEditing : undefined}
              onStatus={remote && identity?.role !== "viewer" ? saveStatus : undefined}
            />
            {!data.length && !hasFilters && identity?.role!=="viewer" && <div className="actions empty-actions"><Link to="/chamados/novo">Criar chamado</Link></div>}
            <div className="actions">
              <button
                disabled={cursors.length === 1}
                onClick={() => setCursors(cursors.slice(0, -1))}
              >
                Anterior
              </button>
              <span>Página {cursors.length}</span>
              <button
                disabled={query.data.next_cursor === null}
                onClick={() => {
                  if (query.data.next_cursor !== null)
                    setCursors([...cursors, query.data.next_cursor]);
                }}
              >
                Próxima
              </button>
            </div>
          </>
        )}
      </section>
    </>
  );
}
