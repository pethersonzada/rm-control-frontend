import {useMemo,useRef,useState} from "react";
import {useWorkspace} from "../hooks/workspace";
import {parseSupply,parsePastedTable,splitCombined,triage,changesFor,statusBlocks,storeCode,missingOccurrences,missingOccurrencesTsv,type SourceOccurrence,type Decision,type ReviewRow} from "../domain/institutionalTriage";
import type {LocalWorkbook} from "../domain/institutionalXlsx";
import {downloadXlsx} from "./InstitutionalWorkbook";

const filters=[["pending","Conferência pendente"],["review","Todos em conferência"],["automatic","Automáticas"],["conflict","Divergências"],["preserved","Preservadas"],["unmatched","Sem correspondência"],["all","Todas"]] as const;
type Filter=typeof filters[number][0];
type Result={rows:ReviewRow[];sourceCount:number;missing:SourceOccurrence[];workbook:LocalWorkbook|null};
const PAGE=30;

export function InstitutionalTriage({storeNames}:{storeNames:Record<string,string>}){
  const {identity}=useWorkspace();
  const [source,setSource]=useState("");
  const [table,setTable]=useState("");
  const [mode,setMode]=useState<"xlsx"|"paste">("xlsx");
  const [file,setFile]=useState<File|null>(null);
  const [first,setFirst]=useState("");
  const [confirmed,setConfirmed]=useState(false);
  const [store,setStore]=useState("");
  const [result,setResult]=useState<Result|null>(null);
  const [decisions,setDecisions]=useState<Record<number,Decision>>({});
  const [filter,setFilter]=useState<Filter>("pending");
  const [search,setSearch]=useState("");
  const [page,setPage]=useState(0);
  const [blockPage,setBlockPage]=useState(0);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [copied,setCopied]=useState("");
  const working=useRef(false);
  const clipboard=useRef(0);
  const selected=store||(identity?.stores.length===1?identity.stores[0]:"");
  const stats=useMemo(()=>{
    let automatic=0,review=0,remaining=0,conflict=0,matched=0,unmatched=0,preserved=0;
    for(const row of result?.rows??[]){
      if(row.matched)matched++;
      if(row.kind==="unmatched")unmatched++;
      if(row.kind==="automatic")automatic++;
      if(row.kind==="review"){review++;if(!decisions[row.row])remaining++;}
      if(row.kind==="conflict")conflict++;
      if(row.kind==="preserved")preserved++;
    }
    return {automatic,review,remaining,conflict,matched,unmatched,preserved};
  },[result,decisions]);
  const visible=useMemo(()=>{
    const q=search.trim().toLocaleLowerCase("pt-BR");
    return (result?.rows??[]).filter(row=>(filter==="all"||row.kind===filter||(filter==="pending"&&row.kind==="review"&&!decisions[row.row]))&&(!q||[row.code,row.plu,row.description,String(row.row)].some(s=>s.toLocaleLowerCase("pt-BR").includes(q))));
  },[result,filter,search,decisions]);
  const safePage=Math.min(page,Math.max(0,Math.ceil(visible.length/PAGE)-1));
  const changes=useMemo(()=>result&&stats.remaining===0?changesFor(result.rows,decisions):[],[result,decisions,stats.remaining]);
  const blocks=useMemo(()=>statusBlocks(changes),[changes]);
  function reset(){clipboard.current++;setResult(null);setDecisions({});setPage(0);setBlockPage(0);setSearch("");setNotice("");setError("");setCopied("");}
  function receiveText(value:string){
    reset();
    const split=splitCombined(value);
    setSource(split.source);
    if(split.table){setTable(split.table);setMode("paste");setConfirmed(false);}
  }
  async function uploadText(f:File|undefined){
    if(!f||working.current)return;
    reset();working.current=true;setBusy(true);
    try{
      if(f.size>5_000_000)throw new Error("Envie um TXT de até 5 MB.");
      receiveText(await f.text());
    }catch(e){setError(e instanceof Error?e.message:"Não foi possível ler o TXT.");}
    finally{working.current=false;setBusy(false);}
  }
  async function analyze(){
    if(working.current||!selected||!source.trim()||!identity?.stores.some(s=>storeCode(s)===storeCode(selected)))return;
    reset();working.current=true;setBusy(true);
    try{
      const supply=parseSupply(source);
      let workbook:LocalWorkbook|null=null;
      if(mode==="xlsx"){
        if(!file||file.size>25_000_000)throw new Error("Selecione o Excel original de até 25 MB.");
        const {openInstitutional}=await import("../domain/institutionalXlsx");
        workbook=await openInstitutional(await file.arrayBuffer());
      }else if(!confirmed)throw new Error("Confirme as linhas reais da seleção no Excel.");
      const targets=workbook?.rows??parsePastedTable(table,Number(first));
      const review=triage(supply,targets,selected);
      setResult({rows:review,sourceCount:new Set(supply.filter(x=>x.store===storeCode(selected)&&x.status).map(x=>x.code)).size,missing:missingOccurrences(supply,targets,selected),workbook});
      setFilter(review.some(x=>x.kind==="review")?"pending":review.some(x=>x.kind==="automatic")?"automatic":"all");
    }catch(e){setError(e instanceof Error?e.message:"Não foi possível analisar os arquivos.");}
    finally{working.current=false;setBusy(false);}
  }
  function decide(row:number,decision:Decision){
    clipboard.current++;setCopied("");setNotice("");setError("");setBlockPage(0);
    setDecisions(old=>({...old,[row]:decision}));
  }
  async function copy(range:string,value:string){
    const attempt=++clipboard.current;
    setCopied("");setNotice("");setError("");
    try{await navigator.clipboard.writeText(value);if(attempt!==clipboard.current)return;setCopied(range);setNotice("Copiado para o Excel. Cole em "+range+".");}
    catch{if(attempt===clipboard.current)setError("Não foi possível copiar. Selecione o conteúdo do bloco e use Ctrl+C.");}
  }
  async function generate(){
    if(!result?.workbook||stats.remaining||!changes.length||working.current)return;
    working.current=true;setBusy(true);setNotice("");setError("");
    try{downloadXlsx(await result.workbook.export(changes),"consolidacao-atualizada.xlsx");setNotice("Cópia gerada. Abra no Excel para recalcular as fórmulas e confira antes de enviar.");}
    catch(e){setError(e instanceof Error?e.message:"Não foi possível gerar o Excel.");}
    finally{working.current=false;setBusy(false);}
  }
  if(!identity||identity.role==="viewer")return null;
  return <section className="form-section stack triage-workspace" aria-label="Atualização em lote">
    <div className="page-heading"><h2>Atualizar situações pelo D-Supply</h2></div>
    <p className="muted">Cole a listagem e a planilha, ou envie os arquivos. Apenas a coluna L será atualizada. Tudo é processado neste navegador.</p>
    <form className="stack" onSubmit={e=>{e.preventDefault();void analyze();}}>
      <div className="triage-inputs">
        <div className="stack">
          <h3>1. Dados do D-Supply</h3>
          <label>Listagem de chamados<textarea rows={6} disabled={busy} value={source} onChange={e=>receiveText(e.target.value)} placeholder="Cole aqui o Ctrl+A / Ctrl+C, com os produtos expandidos."/></label>
          <label>Ou enviar TXT (aceita as duas tabelas no mesmo arquivo)<input type="file" accept=".txt,text/plain" disabled={busy} onChange={e=>{void uploadText(e.target.files?.[0]);e.target.value="";}}/></label>
        </div>
        <div className="stack">
          <h3>2. Planilha atual</h3>
          <div className="quick-filters" aria-label="Formato da planilha">
            <button type="button" aria-pressed={mode==="xlsx"} disabled={busy} onClick={()=>{reset();setMode("xlsx");}}>Arquivo XLSX</button>
            <button type="button" aria-pressed={mode==="paste"} disabled={busy} onClick={()=>{reset();setMode("paste");}}>Colar dados</button>
          </div>
          {mode==="xlsx"?<label>Excel oficial<input type="file" accept=".xlsx" required disabled={busy} onChange={e=>{reset();setFile(e.target.files?.[0]??null);}}/></label>:<>
            <label>Dados da planilha (colunas A a P, com cabeçalho)<textarea rows={5} value={table} required disabled={busy} onChange={e=>{reset();setTable(e.target.value);setConfirmed(false);}} placeholder="Cole a seleção da aba Consolidação_Chamados."/></label>
            <label>Primeira linha de dados no Excel<input type="number" required min={8} max={100000} value={first} disabled={busy} onChange={e=>{reset();setFirst(e.target.value);setConfirmed(false);}} placeholder="Ex.: 8"/></label>
            <label className="checkbox"><input type="checkbox" required checked={confirmed} disabled={busy} onChange={e=>{reset();setConfirmed(e.target.checked);}}/>Confirmo que as linhas estão na ordem original, sem filtros, linhas ocultas ou lacunas omitidas.</label>
            <p className="muted">Com texto colado, não é possível verificar fórmulas ocultas ou a posição física das linhas. Use o XLSX se houver dúvida.</p>
          </>}
        </div>
      </div>
      <label>Loja<select required value={selected} disabled={busy} onChange={e=>{reset();setStore(e.target.value);}}><option value="">Selecione</option>{identity.stores.map(s=><option key={s} value={s}>{storeNames[s]??s}</option>)}</select></label>
      <button className="primary" disabled={busy||!selected||!source.trim()||(mode==="xlsx"?!file:!table.trim()||!first||!confirmed)}>{busy?"Processando…":"Cruzar e revisar"}</button>
    </form>
    {result&&<>
      <dl className="plan-summary triage-summary">
        <div><dt>Chamados reconhecidos na origem</dt><dd>{result.sourceCount}</dd></div>
        <div><dt>Linhas cruzadas</dt><dd>{stats.matched}</dd></div>\n        <div><dt>Chamados ausentes na planilha</dt><dd>{result.missing.length}</dd></div>
        <div><dt>Atualizações automáticas</dt><dd>{stats.automatic}</dd></div>
        <div><dt>Conferência pendente</dt><dd>{stats.remaining}/{stats.review}</dd></div>
        <div><dt>Divergências preservadas</dt><dd>{stats.conflict}</dd></div>
        <div><dt>Sem correspondência</dt><dd>{stats.unmatched}</dd></div>
      </dl>
      {result.missing.length>0&&<section className="stack" aria-label="Chamados ausentes na planilha">
        <h3>Chamados novos para conferência</h3>
        <p className="muted">{result.missing.length} chamado(s) da origem ainda não aparecem nesta planilha: {result.missing.slice(0,20).map(record=>record.code).join(", ")}{result.missing.length>20?"…":""}. A atualização da coluna L não cria linhas novas.</p>
        <p className="muted">Copie uma relação auxiliar com chamado, loja, situação e PLUs. Ela não corresponde às colunas A a P do modelo institucional e exige revisão antes de qualquer inclusão.</p>
        <button type="button" disabled={busy} onClick={()=>void copy("relação auxiliar de chamados novos",missingOccurrencesTsv(result.missing))}>Copiar relação de chamados novos (TSV)</button>
      </section>}
      {stats.matched===0&&<p role="status" className="triage-attention"><strong>Nenhuma linha cruzada.</strong> Os chamados da origem não foram associados a nenhuma linha da loja selecionada. Confira se a planilha contém os mesmos números de chamado e PLUs, e se a seleção inclui as linhas corretas. Nenhuma atualização será proposta.</p>}
      {stats.matched>0&&changes.length===0&&stats.remaining===0&&<p role="status" className="muted">Há linhas reconhecidas, mas nenhuma situação conclusiva a aplicar. Chamados em conferência permanecem pendentes; a ausência de alterações não significa aprovação.</p>}
      {stats.remaining>0&&<p className="triage-attention"><strong>Conferência individual obrigatória.</strong> Resolva {stats.remaining} item(ns) para liberar a exportação. Finalizado não significa aprovado.</p>}
      <div className="quick-filters" aria-label="Filtrar revisão">{filters.map(([value,label])=><button type="button" key={value} disabled={busy} aria-pressed={filter===value} onClick={()=>{setFilter(value);setPage(0);}}>{label}{value==="pending"?" ("+stats.remaining+")":value==="review"?" ("+stats.review+")":value==="automatic"?" ("+stats.automatic+")":value==="conflict"?" ("+stats.conflict+")":""}</button>)}</div>
      <label>Pesquisar na revisão<input value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}} placeholder="Chamado, PLU, produto ou linha"/></label>
      <div className="table-wrap triage-table" role="region" aria-label="Revisão de situações" tabIndex={0}>
        <table><thead><tr><th scope="col">Linha</th><th scope="col">Chamado / PLU</th><th scope="col">Produto</th><th scope="col">Planilha</th><th scope="col">D-Supply</th><th scope="col">Decisão</th></tr></thead>
        <tbody>{visible.slice(safePage*PAGE,(safePage+1)*PAGE).map(row=><tr key={row.row}>
          <td className="numeric">L{row.row}</td><td><strong>{row.code}</strong><small>PLU {row.plu}</small></td>
          <td>{row.description||"—"}</td><td>{row.status||"—"}</td><td>{row.official||"—"}</td>
          <td><small>{row.reason}</small>{row.kind==="automatic"?<strong>{row.automatic}</strong>:row.kind==="review"?<div className="triage-decisions">{([["APROVADO","Aprovar"],["REPROVADO","Reprovar"],["manter","Manter pendente"]] as const).map(([decision,label])=><button key={decision} type="button" disabled={busy} aria-label={label+" linha "+row.row} aria-pressed={decisions[row.row]===decision} onClick={()=>decide(row.row,decision)}>{label}</button>)}</div>:<span className="muted">Sem alteração</span>}</td>
        </tr>)}</tbody></table>
      </div>
      {!visible.length&&<p className="empty">Nenhum item neste filtro.</p>}
      {visible.length>PAGE&&<div className="actions"><button disabled={safePage===0} onClick={()=>setPage(safePage-1)}>Anterior</button><span>Página {safePage+1} de {Math.ceil(visible.length/PAGE)}</span><button disabled={(safePage+1)*PAGE>=visible.length} onClick={()=>setPage(safePage+1)}>Próxima</button></div>}
      <section className="stack" aria-label="Exportar revisão">
        <h3>Resultado final</h3>
        {stats.remaining>0?<p className="muted">A exportação é liberada após decidir todos os itens de conferência.</p>:<>
          <p><strong>{changes.length}</strong> células a atualizar · {blocks.length} bloco(s) de colagem.</p>
          {result.workbook&&<button className="primary" disabled={busy||!changes.length} onClick={()=>void generate()}>Baixar XLSX atualizado</button>}
          {blocks.length>0&&<p className="muted">Aba Consolidação_Chamados. Cole cada bloco na primeira célula indicada. Não cole os blocos juntos.</p>}
          {blocks.slice(blockPage*PAGE,(blockPage+1)*PAGE).map(b=><div className="paste-block" key={b.range}><strong>{b.range}</strong><details><summary>Ver TSV</summary><textarea aria-label={"TSV "+b.range} readOnly rows={3} value={b.text}/></details><button type="button" disabled={busy} aria-label={"Copiar "+b.range} data-copied={copied===b.range} onClick={()=>void copy(b.range,b.text)}>{copied===b.range?"Copiado ✓":"Copiar "+b.range}</button></div>)}
          {blocks.length>PAGE&&<div className="actions"><button disabled={blockPage===0} onClick={()=>setBlockPage(p=>p-1)}>Anterior</button><span>Blocos · {blockPage+1}/{Math.ceil(blocks.length/PAGE)}</span><button disabled={(blockPage+1)*PAGE>=blocks.length} onClick={()=>setBlockPage(p=>p+1)}>Próxima</button></div>}
        </>}
      </section>
    </>}
    {notice&&<p role="status" className="notice">{notice}</p>}
    {error&&<p role="alert" className="error">{error}</p>}
  </section>;
}
