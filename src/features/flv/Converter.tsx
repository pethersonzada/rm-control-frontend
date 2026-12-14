import { useEffect, useRef, useState } from "react";
import type { ClipboardEvent, FormEvent } from "react";
import { parseRows } from "./parse";
import { exportable, validate } from "./validate";
import type { Conversion, Layout, Product, Status } from "./model";
import { fromCsv, fromHtml, fromText, fromWorkbook } from "./input";
import type { Input } from "./input";
import { copyRows, download, legacyRows, safeText, toTsv, workbookBytes } from "./export";
import "./converter.css";

const statuses: Status[] = ["OK", "Sobra", "Falta", "Pendente", "Revisar"];
const validityFields = [["quantity", "Quantidade"], ["expiry", "Validade"],
  ["remaining", "Vencimento"], ["life", "Vida útil"]] as const;
const fields = [
  ["item", "PLU e descrição"], ["code", "Código de conferência"], ["invoice", "Quantidade da nota"],
  ["checked", "Conferido"], ["difference", "Diferença"], ["stock", "Dias de estoque"],
  ["quantity", "Quantidade da validade"], ["expiry", "Validade"], ["remaining", "Vencimento"],
  ["life", "Vida útil"], ["timestamp", "Data e hora"], ["inspector", "Conferente"],
  ["pallets", "Paletes"], ["packaging", "Embalagem"],
] as const;

export default function Converter() {
  const [text, setText] = useState("");
  const [input, setInput] = useState<Input>();
  const [result, setResult] = useState<Conversion>();
  const [layout, setLayout] = useState<Layout>("compact");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [view, setView] = useState<"products" | "legacy">("products");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const area = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => () => { generation.current++; }, []);

  const products = result?.products ?? [];
  const rows = legacyRows(products, layout);
  const excluded = products.filter(product => !exportable(product));
  const needsConfirmation = excluded.length > 0 || Boolean(result?.issues.length);
  const exportDisabled = busy || !rows.length || (needsConfirmation && !confirmed);

  function resetOutput() {
    generation.current++;
    setBusy(false);
    setResult(undefined);
    setFeedback("");
    setError("");
    setConfirmed(false);
  }

  function receive(value: string, html = "") {
    resetOutput();
    setText(value);
    try{setInput(html ? fromHtml(html) : undefined);}catch(failure){setInput(undefined);setError((failure as Error).message);}
    if (fileInput.current) fileInput.current.value = "";
  }

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const html = event.clipboardData.getData("text/html");
    let parsed:Input|undefined;
    try{parsed=html?fromHtml(html):undefined;}catch(failure){event.preventDefault();resetOutput();setInput(undefined);setText("");setError((failure as Error).message);return;}
    if (parsed) {
      event.preventDefault();
      receive(event.clipboardData.getData("text/plain") || parsed.rows.map(row => row.join("\t")).join("\n"), html);
    }
  }

  async function pasteButton() {
    const id = generation.current;
    try {
      if (navigator.clipboard?.read) {
        try {
          const items = await navigator.clipboard.read();
          const item = items.find(entry => entry.types.includes("text/html") || entry.types.includes("text/plain"));
          if (item) {
            const html = item.types.includes("text/html") ? await (await item.getType("text/html")).text() : "";
            const value = item.types.includes("text/plain") ? await (await item.getType("text/plain")).text() : "";
            if (generation.current === id) receive(value, html);
            return;
          }
        } catch {
          // Plain text access may still be available.
        }
      }
      const value = await navigator.clipboard.readText();
      if (generation.current === id) receive(value);
    } catch {
      if (generation.current === id) {
        setError("O navegador bloqueou o acesso à área de transferência. Use Ctrl+V no campo.");
        area.current?.focus();
      }
    }
  }

  async function readFile(file: File) {
    resetOutput();
    setText("");
    setInput(undefined);
    const id = generation.current;
    setBusy(true);
    try {
      if (file.size > 5_000_000) throw new Error("Selecione um arquivo de até 5 MB.");
      const parsed = /\.xlsx$/i.test(file.name) ? await fromWorkbook(file) :
        /\.csv$/i.test(file.name) ? fromCsv(await file.text()) : fromText(await file.text());
      if (generation.current === id) setInput(parsed);
    } catch (failure) {
      if (generation.current === id) setError(failure instanceof Error && failure.message.startsWith("Use uma planilha") ?
        failure.message : "Não foi possível ler o arquivo FLV. Confira a extensão e o conteúdo.");
    } finally {
      if (generation.current === id) setBusy(false);
    }
  }

  function convert(event: FormEvent) {
    event.preventDefault();
    let source:Input;
    try{source=input??fromText(text);}catch(failure){setResult(undefined);setError((failure as Error).message);return;}
    if(source.rows.length>10001||source.rows.some(row=>row.length>11)){setResult(undefined);setError("Limite de 10.000 linhas e 11 colunas FLV.");return;}
    const converted = parseRows(source.rows);
    setResult(converted);
    setLayout(converted.layout);
    setConfirmed(false);
    setError(converted.products.length ? "" : "Nenhum produto identificado. Confira os dados colados.");
    setFeedback(`Formato identificado: ${source.format}.`);
    setView("products");
  }

  function update(index: number, changes: Partial<Product>) {
    setConfirmed(false);
    setFeedback("");
    setResult(previous => previous && ({
      ...previous,
      products: previous.products.map((product, position) => position === index ? {...product, ...changes} : product),
    }));
  }

  async function output(kind: "copy" | "xlsx" | "tsv") {
    const id = generation.current;
    setBusy(true);
    setError("");
    try {
      if (kind === "copy") await copyRows(rows, layout);
      else if (kind === "tsv") download(new Blob([toTsv(rows)], {type: "text/tab-separated-values;charset=utf-8"}), kind);
      else {
        const bytes = await workbookBytes(rows, layout);
        if (generation.current !== id) return;
        download(new Blob([bytes], {type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}), kind);
      }
      if (generation.current === id) setFeedback(kind === "copy" ? "Planilha copiada." : "Download iniciado.");
    } catch {
      if (generation.current === id) setError(kind === "copy" ? "Não foi possível copiar. Baixe o TSV ou o Excel." : "Não foi possível gerar o arquivo.");
    } finally {
      if (generation.current === id) setBusy(false);
    }
  }

  return <div className="flv-converter stack">
    <div className="page-heading"><h1>Conversor FLV</h1></div>
    <form className="form-section stack" onSubmit={convert}>
      <label htmlFor="flv-source">Dados da conferência</label>
      <textarea id="flv-source" ref={area} rows={7} value={text} onPaste={handlePaste}
        onChange={event => receive(event.target.value)} placeholder="Cole a tabela de conferência do FLV aqui" />
      <label>Arquivo Excel, CSV ou TSV
        <input ref={fileInput} type="file" accept=".xlsx,.csv,.tsv,.txt" onChange={event => {
          const file = event.target.files?.[0];
          if (file) void readFile(file);
        }} />
      </label>
      {input && <p className="muted">Entrada identificada como {input.format}.</p>}
      <div className="actions">
        <button className="primary" type="submit" disabled={busy || (!text.trim() && !input)}>Converter</button>
        <button className="secondary" type="button" onClick={() => void pasteButton()}>Colar dados</button>
        <button className="secondary" type="button" onClick={() => { receive(""); area.current?.focus(); }}>Limpar</button>
      </div>
    </form>
    {feedback && <p role="status" className="notice">{feedback}</p>}
    {error && <p role="alert" className="error">{error}</p>}
    {result && <section className="form-section stack" aria-label="Resultados da conversão">
      <h2>Prévia da conversão</h2>
      <ul className="flv-summary" aria-label="Resumo">
        <li>Identificados: {products.length}</li>
        <li>Convertidos: {products.length - excluded.length}</li>
        {statuses.slice(0, 4).map(status => <li key={status}>{status}: {products.filter(product => product.status === status).length}</li>)}
        <li>Ruptura: {products.filter(product => product.rupture).length}</li>
        <li>Inconsistências: {products.filter(product => validate(product).length > 0).length + result.issues.length}</li>
        <li>Excluídos: {excluded.length}</li>
      </ul>
      {result.issues.length > 0 && <ul className="notice">{result.issues.map(issue => <li key={issue}>{issue}</li>)}</ul>}
      {excluded.length > 0 && <details className="notice" open>
        <summary>Produtos excluídos da exportação ({excluded.length})</summary>
        <ul>{excluded.map((product, index) => <li key={index}>{product.item} · {product.status === "Pendente" ?
          "Conferência pendente" : validate(product).join(" ")}</li>)}</ul>
      </details>}
      <div className="actions" role="group" aria-label="Visualização">
        <button type="button" className="secondary" aria-pressed={view === "products"} onClick={() => setView("products")}>Conferir produtos</button>
        <button type="button" className="secondary" aria-pressed={view === "legacy"} onClick={() => setView("legacy")}>Formato antigo</button>
      </div>
      {view === "products" ? products.map((product, index) => <details className="flv-product" key={index}>
        <summary>{product.item} · {product.status}{product.rupture && " · Ruptura"}{validate(product).length > 0 && " · Revisar dados"}</summary>
        <div className="flv-fields">
          <label>Status
            <select value={product.status} onChange={event => update(index, {status: event.target.value as Status})}>
              {statuses.map(status => <option key={status}>{status}</option>)}
            </select>
          </label>
          {fields.map(([key, label]) => <label key={key}>{label}
            <input value={product[key]} onChange={event => update(index, {[key]: event.target.value})} />
          </label>)}
          <label className="flv-check"><input type="checkbox" checked={product.rupture}
            onChange={event => update(index, {rupture: event.target.checked})} /> Ruptura informada</label>
        </div>
        {product.additionalValidity.map((lot, lotIndex) => <fieldset className="flv-fields" key={lotIndex}>
          <legend>Registro de validade {lotIndex + 2}</legend>
          {validityFields.map(([key, label]) => <label key={key}>{label}
            <input value={lot[key]} onChange={event => {
              const value = event.target.value;
              update(index, {additionalValidity: product.additionalValidity.map((record, position) =>
                position === lotIndex ? {...record, [key]: value} : record)});
            }} />
          </label>)}
        </fieldset>)}
        {validate(product).length > 0 && <ul>{validate(product).map(message => <li key={message}>{message}</li>)}</ul>}
        {product.issues.length > 0 && <button className="secondary" type="button"
          onClick={() => update(index, {issues: []})}>Confirmar revisão dos campos</button>}
      </details>) : <div className="flv-table" role="region" aria-label="Prévia da planilha antiga" tabIndex={0}>
        {rows.length ? <table aria-label="Dados exportados"><tbody>{rows.map((row, index) =>
          <tr key={index}>{row.map((cell, column) => <td key={column}>{safeText(cell)}</td>)}</tr>)}</tbody></table> :
          <p>Nenhum registro disponível para exportação.</p>}
      </div>}
      <label>Posição dos dados de validade
        <select value={layout} onChange={event => { setLayout(event.target.value as Layout); setFeedback(""); }}>
          <option value="compact" disabled={products.some(product => product.additionalValidity.length > 0)}>Colunas B a E</option>
          <option value="merged">Colunas F a I com mesclagem no Excel</option>
        </select>
      </label>
      {needsConfirmation && <label className="flv-check">
        <input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
        Revisei os avisos e quero exportar somente os registros válidos.
      </label>}
      <div className="actions">
        <button className="primary" disabled={exportDisabled} onClick={() => void output("copy")}>Copiar planilha convertida</button>
        <button className="secondary" disabled={exportDisabled} onClick={() => void output("xlsx")}>Baixar Excel (.xlsx)</button>
        <button className="secondary" disabled={exportDisabled} onClick={() => void output("tsv")}>Baixar TSV (.tsv)</button>
      </div>
    </section>}
  </div>;
}
