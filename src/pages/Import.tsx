import { hasValidImportSnapshots, preservePreviewSnapshot } from "../services/importSnapshot";
import { Link } from "react-router-dom";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { RecordTable } from "../components/RecordTable";
import { ApprovalReview } from "../components/ApprovalReview";
import { InstitutionalWorkbook } from "../components/InstitutionalWorkbook";
import type { ApprovalCandidate, ImportState, Occurrence, Preview } from "../domain/types";
import { useWorkspace } from "../hooks/workspace";
import { ApiError, demo } from "../services/api";
import {
  demoPreview,
  demoSave,
  scenarios,
  type Scenario,
} from "../services/demo";

const columns = ["DATA RECEBIMENTO", "LOJA", "PLU", "N° CHAMADO", "TIPO DA DIVERGENCIA", "QTD DIVERGENTE", "VALOR DA DIVERGENCIA", "DATA RETORNO CD", "CD ORIGEM", "N° BDV", "SITUACAO DO CHAMADO", "VOLUME", "DESCRICAO PRODUTO", "CATEGORIA"];
const labels: Record<ImportState, string> = {new:"Novos",updated:"Alterações",unchanged:"Sem alterações",conflicts:"Conflitos"};

export function ImportPage() {
  const { remote, identity } = useWorkspace();
  const client = useQueryClient();
  const [scenario, setScenario] = useState<Scenario>("list");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [approvals,setApprovals]=useState<ApprovalCandidate[]>([]);
  const [part, setPart] = useState(0);
  const [mappingStep, setMappingStep] = useState(false);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const [editing, setEditing] = useState(false);
  const [source, setSource] = useState<"text" | "workbook" | "sample">(demo ? "sample" : "text");
  const [busy, setBusy] = useState<"analyze" | "save" | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [mapping, setMapping] = useState<Record<string,string>>({});
  const [sheets,setSheets] = useState<Record<string,string[]>>({});
  const [autoApply,setAutoApply] = useState(false);
  const [sheet,setSheet] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const saving = useRef(false);
  const sent = useRef(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [completed,setCompleted]=useState(false);
  const active = useRef<AbortController | null>(null);
  const batch = useRef("");

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => { if (preview) previewHeading.current?.focus(); }, [Boolean(preview)]);

  function clear() {
    setCompleted(false);
    setPreview(null);
    setNotice("");
    setError("");
    setPart(0);
    setEditing(false);
  }

  function discard() {
    clear();
    form.current?.reset();
    setApprovals([]);
    setFile(null);
    setMappingStep(false);
    setMapping({});
    sent.current = false;
  }

  const clipboardField = useRef<HTMLTextAreaElement>(null);
  async function readImage(image: File) {
    if (!remote || busy || active.current) return;
    if (image.size > 5_000_000) { setError("Envie uma imagem de até 5 MB."); return; }
    if (clipboardField.current?.value && !window.confirm("Substituir o texto atual pela leitura do print?")) return;
    const controller = new AbortController();
    active.current = controller; clear(); setApprovals([]); setBusy("analyze");
    try {
      const result = await remote.readImage(image,controller.signal);
      if (clipboardField.current && !controller.signal.aborted) {
        setAutoApply(false);
        clipboardField.current.value = result.text;
        setApprovals(result.approvals??[]);
        setNotice(result.text ? "Revise o texto e os candidatos de aprovação antes de analisar. As cores não modificam o status oficial do chamado." : "Nenhum texto legível. Cole a listagem original.");
      }
    } catch (e) { if (!controller.signal.aborted) setError((e as Error).message); }
    finally { active.current = null; setBusy(null); }
  }

  async function inspectMapping() {
    if(busy || sent.current) return;
    if (source === "workbook") {
      if (!file || file.size === 0 || file.size > 21_000_000) {
        setError("Selecione um arquivo XLSX de até 21 MB.");
        return;
      }
      setBusy("analyze");
      try {
        const {Workbook} = await import("exceljs");
        const workbook = new Workbook();
        await workbook.xlsx.load(await file.arrayBuffer());
        const headers = Object.fromEntries(workbook.worksheets.map(tab => {
          const titles:string[] = [];
          tab.getRow(1).eachCell(cell => { if (cell.text.trim()) titles.push(cell.text.trim()); });
          return [tab.name, [...new Set(titles)]];
        }));
        setSheets(headers); setSheet(""); setMapping({}); setMappingStep(true);
      } catch { setError("Não foi possível ler a planilha XLSX."); return; }
      finally { setBusy(null); }
      setError("");
      return;
    }
  }

  async function analyze(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || sent.current || active.current || saving.current) return;
    clear();
    if (!remote || source === "sample") {
      setPreview(demoPreview(scenario));
      return;
    }
    const data = new FormData(event.currentTarget);
    const controller = new AbortController();
    active.current = controller;
    setBusy("analyze");
    try {
      if (
        source === "workbook" &&
        (!file || file.size === 0 || file.size > 21_000_000)
      ) {
        throw new Error("Selecione um arquivo XLSX de até 21 MB.");
      }
      const result =
        source === "workbook"
          ? await remote.workbook(
              file!,
              mappingStep ? String(data.get("sheet") || "").trim() : "",
              data.has("partial"),
              controller.signal,
              Object.fromEntries(Object.entries(mapping).filter(([,value])=>value.trim()).map(([key,value])=>[key,value.trim()])),
            )
          : await remote.clipboard(
              String(data.get("text") || ""),
              String(data.get("code") || "").trim(),
              controller.signal,
              String(data.get("target_store") || ""),
            );
      if (!controller.signal.aborted) {
        batch.current = crypto.randomUUID();
        sent.current = false;
        setPreview(result);
        if (source === "text" && autoApply && result.auto_safe === true && !result.blocked && !result.warnings.length) {
          if (!hasValidImportSnapshots(result.records)) {
            setError("Prévia sem versão válida. Analise novamente antes de confirmar.");
            return;
          }
          sent.current = true;
          setBusy("save");
          const saved = await remote.confirm(result.records,batch.current);
          await client.invalidateQueries();
          discard();
          setCompleted(true);
          setNotice(`${saved.saved} chamado(s) processado(s). Novos: ${result.comparison?.new ?? 0}. Alterados: ${result.comparison?.updated ?? 0}. Sem alteração: ${result.comparison?.unchanged ?? 0}.`);
        }
      }
    } catch (caught) {
      if (caught instanceof ApiError && ([400, 401, 403, 413, 422, 429].includes(caught.status) ||
          (caught.status === 409 && caught.message.includes("depois da prévia")))) {
        sent.current = false;
      }
      if (controller.signal.aborted) setNotice("Prévia cancelada.");
      else setError((caught as Error).message);
    } finally {
      active.current = null;
      setBusy(null);
    }
  }

  function edit(record: Occurrence) {
    setEditing(false);
    batch.current = crypto.randomUUID();
    setPreview(
      (previous) =>
        previous && {
          ...previous,
          records: previous.records.map((item) =>
            item.code === record.code && item.destination === record.destination
              ? preservePreviewSnapshot(item, record)
              : item,
          ),
        },
    );
  }

  async function confirm() {
    if (!preview || preview.blocked || !preview.records.length || saving.current) return;
    if (remote && source !== "sample" && !hasValidImportSnapshots(preview.records)) {
      setError("Prévia sem versão válida. Analise novamente antes de confirmar.");
      return;
    }
    saving.current = true;
    sent.current = Boolean(remote && source !== "sample");
    setBusy("save");
    setError("");
    try {
      const result = remote && source !== "sample"
        ? await remote.confirm(preview.records, batch.current)
        : demoSave(scenario);
      await client.invalidateQueries();
      discard();
      setCompleted(true);
      setNotice(`${result.saved} chamado(s) salvo(s).`);
    } catch (caught) {
      if (caught instanceof ApiError && ([400,401,403,413,422,429].includes(caught.status) || (caught.status===409 && caught.message.includes("depois da prévia")))) sent.current = false;
      setError((caught as Error).message);
    } finally {
      saving.current = false;
      setBusy(null);
    }
  }

  return (
    <>
      <div className="page-heading"><h1>Importar chamados</h1></div>
      {source==="text"&&approvals.length>0&&<ApprovalReview candidates={approvals}/>}
      <form ref={form} className="form-section stack" onSubmit={analyze} hidden={Boolean(preview)||(!demo&&completed)}>
        <fieldset disabled={busy !== null || sent.current}>
          {(!remote || source === "sample") && (
            <>
              <label htmlFor="scenario">Cenário de importação</label>
              <select
                id="scenario"
                value={scenario}
                onChange={(event) => {
                  setScenario(event.target.value as Scenario);
                  clear();
                }}
              >
                {Object.entries(scenarios).map(([key, sample]) => (
                  <option key={key} value={key}>
                    {sample.label}
                  </option>
                ))}
              </select>
            </>
          )}
          {remote && (
            <>
              <label htmlFor="source">Origem dos dados</label>
              <select
                id="source"
                value={source}
                onChange={(event) => {
                  setSource(event.target.value as typeof source);
                  discard();
                }}
              >
                {!demo && <option value="text">Colar dados do sistema</option>}
                {demo && <option value="sample">Cenário de exemplo</option>}
                <option value="workbook">Histórico XLSX</option>
              </select>
              {source === "text" && (
                <>
                  <label htmlFor="clipboard">
                    Listagem e detalhes copiados
                  </label>
                  <p className="muted">Cole texto ou print com Ctrl+V.</p>
                  <label>Enviar print para transcrição local<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{
                    const image=e.target.files?.[0]; e.target.value=""; if(image) void readImage(image);
                  }}/></label>
                  <textarea ref={clipboardField} onPaste={e=>{
                    const image=Array.from(e.clipboardData.items).find(item=>item.kind==="file" && item.type.startsWith("image/"))?.getAsFile();
                    if(image){e.preventDefault();void readImage(image);}
                  }}
                    name="text"
                    id="clipboard"
                    rows={8}
                    required
                    maxLength={2_000_000}
                    onChange={clear}
                  />
                  <details><summary>Opções de importação</summary><label className="checkbox"><input type="checkbox" checked={autoApply} onChange={e=>setAutoApply(e.target.checked)}/>Aplicar automaticamente lotes confiáveis. Lotes com avisos exigem revisão.</label>
                  <label htmlFor="code">
                    Código do chamado detalhado, se houver ambiguidade
                  </label>
                  <input
                    name="code"
                    id="code"
                    inputMode="numeric"
                    pattern="[0-9]+"
                    maxLength={40}
                    onChange={clear}
                  />
                  <label htmlFor="target-store">Loja do chamado detalhado (opcional)</label>
                  <select id="target-store" name="target_store" onChange={clear}><option value="">Detectar na listagem</option>{identity?.stores.map(s=><option key={s}>{s}</option>)}</select></details>
                </>
              )}
              {source === "workbook" && (
                <>
                  <div>
                  <label htmlFor="workbook">Planilha XLSX de até 21 MB</label>
                  <input
                    type="file"
                    id="workbook"
                    accept=".xlsx"
                    required
                    onChange={(event) => {
                      setFile(event.target.files?.[0] || null);
                      clear();setMappingStep(false);setSheet("");setMapping({});
                    }}
                  />
                  </div>
                  {!mappingStep&&<button type="button" disabled={busy!==null||!file} onClick={()=>void inspectMapping()}>Mapear colunas (opcional)</button>}
                  <div className="stack" hidden={!mappingStep}>
                  <label htmlFor="sheet">
                    Nome da aba, se houver mais de uma aba compatível
                  </label>
                  <select id="sheet" name="sheet" value={sheet} onChange={e=>{setSheet(e.target.value);setMapping({});clear();}}>
                    <option value="">Detectar automaticamente</option>
                    {Object.keys(sheets).map(name=><option key={name}>{name}</option>)}
                  </select>
                  {file && <p className="muted">{file.name} · {(file.size/1_000_000).toFixed(2)} MB</p>}
                  <details><summary>Mapear cabeçalhos diferentes (opcional)</summary><p className="muted">Selecione o título da sua planilha somente para colunas que têm outro nome.</p><div className="filter-grid">{columns.map(column=><label key={column}>{column}<select value={mapping[column]??""} onChange={e=>{setMapping({...mapping,[column]:e.target.value});clear();}}>
                    <option value="">Detectar automaticamente</option>
                    {(sheet ? sheets[sheet] : [...new Set(Object.values(sheets).flat())]).map(title=><option key={title}>{title}</option>)}
                  </select></label>)}</div></details>
                  <label className="checkbox">
                    <input type="checkbox" name="partial" onChange={clear} />
                    Excluir chamados com conflito e importar as linhas válidas
                  </label>
                  </div>
                </>
              )}
            </>
          )}
        </fieldset>
        <div className="actions wizard-actions">
          <button className="primary" disabled={busy !== null || sent.current}>
            {busy==="analyze"?"Analisando…":"Analisar dados"}
          </button>
          {source === "workbook" && mappingStep && !busy && <button type="button" onClick={() => {setMappingStep(false);setMapping({});setSheet("");}}>Usar detecção automática</button>}
          <button type="button" disabled={busy !== null} onClick={()=>{if(!sent.current||window.confirm("A gravação anterior pode ter sido concluída. Confira os chamados antes de abrir outro lote. Descartar a prévia?"))discard();}}>Limpar importação</button>
          {busy === "analyze" && (
            <button
              type="button"
              className="secondary"
              disabled={!active.current} onClick={() => active.current?.abort()}
            >
              Cancelar prévia
            </button>
          )}
        </div>
        {busy === "analyze" && (
          <div role="status" className="working-feedback"><p>Enviando e analisando dados…</p><progress aria-label="Processando a importação" /></div>
        )}
        {notice && (demo||!completed) && <div className="notice actions"><p role="status">{notice}</p>{!demo&&<Link to="/planilha">Copiar ou gerar Excel</Link>}</div>}
        {!preview && error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </form>
      {!demo&&completed&&<section className="form-section stack"><div className="page-heading"><p role="status" className="notice">{notice}</p><button onClick={discard}>Nova importação</button></div><InstitutionalWorkbook standalone storeNames={{}}/><Link to="/chamados">Voltar à fila</Link></section>}
      {preview && (
        <section className="form-section stack" aria-label="Prévia">
          <h2 ref={previewHeading} tabIndex={-1}>Conferência da importação</h2>
          <p>
            {preview.records.length} chamado(s) reconhecido(s)
            {preview.sheet ? ` na aba ${preview.sheet}` : ""}.
          </p>

          {preview.comparison && <dl className="metrics">{Object.entries(preview.comparison).map(([state,count])=><div key={state}><dt>{labels[state as ImportState]}</dt><dd>{count}</dd></div>)}</dl>}
          {preview.counts && (
            <p>
              {preview.counts.rows} linhas analisadas ·{" "}
              {preview.counts.invalid_rows} rejeitadas ·{" "}
              {preview.counts.omitted_rows} excluídas da importação ·{" "}
              {preview.counts.rows_without_value} sem valor informado
            </p>
          )}
          {preview.blocked && (
            <p role="alert" className="error">
              Corrija os registros na origem e analise novamente.
            </p>
          )}
          {preview.warnings.length > 0 && (
            <ul className="warnings">
              {preview.warnings.map((value, index) => (
                <li key={index}>{value}</li>
              ))}
            </ul>
          )}
          <RecordTable
            records={preview.records.slice(part * 50, (part + 1) * 50)}
            classifications={preview.classifications}
            onEdit={remote && source !== "sample" && !preview.blocked && !busy && !sent.current ? edit : undefined}
          />
          {preview.records.length > 50 && (
            <div className="actions">
              <button disabled={part === 0} onClick={() => setPart(part - 1)}>
                Anteriores
              </button>
              <button
                disabled={(part + 1) * 50 >= preview.records.length}
                onClick={() => setPart(part + 1)}
              >
                Próximos
              </button>
              <span>Página {part + 1}</span>
            </div>
          )}
          {remote && source !== "sample" && !preview.blocked && (
            <label className="checkbox">
              <input
                type="checkbox"
                disabled={busy !== null}
                checked={editing}
                onChange={(event) => setEditing(event.target.checked)}
              />
              Revisei a prévia e autorizo a gravação
            </label>
          )}
          {error && <p role="alert" className="error">{error}</p>}
          <div className="actions">
            <button
              className="primary"
              onClick={() => void confirm()}
              disabled={
                busy !== null ||
                Boolean(preview.blocked) ||
                !preview.records.length ||
                Boolean(remote && source !== "sample" && !editing)
              }
            >
              {busy === "save" ? "Gravando…" : sent.current ? "Reenviar confirmação" : "Confirmar importação"}
            </button>
            {!sent.current && <button type="button" disabled={busy !== null} onClick={clear}>Voltar e corrigir</button>}
            <button disabled={busy !== null} onClick={()=>{if(!sent.current||window.confirm("A confirmação anterior pode ter sido gravada. Descartar?"))discard();}}>Cancelar importação</button>
          </div>
        </section>
      )}
    </>
  );
}
