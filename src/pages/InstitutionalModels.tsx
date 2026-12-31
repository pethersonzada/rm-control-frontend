import {useState,useRef} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {Link} from "react-router-dom";
import {useWorkspace} from "../hooks/workspace";
import {QueryState} from "../components/QueryState";
import {downloadXlsx} from "../components/InstitutionalWorkbook";
import type {TemplateKind,TemplatePreview,TemplateSelection,DivergenceFields} from "../domain/types";

const kinds:Record<TemplateKind,string>={consolidacao:"Consolidação",divergencia:"Divergência"};
const emptyDetails=():DivergenceFields=>({store_name:"",manager:"",responsible:"",supplier:"",invoices:"",quantities:[{expected:"",received:"",difference:""}]});
const split=(value:string)=>value.trim().split(/[\s,;]+/).filter(Boolean);
const show=(value:unknown)=>value==null?"—":typeof value==="object"?JSON.stringify(value):String(value);
export default function InstitutionalModels(){
  const {identity,remote}=useWorkspace();
  const client=useQueryClient();
  const [store,setStore]=useState(identity?.stores[0]??"");
  const [kind,setKind]=useState<TemplateKind>("consolidacao");
  const [file,setFile]=useState<File|null>(null);
  const [label,setLabel]=useState("");
  const [ranges,setRanges]=useState("");
  const [selected,setSelected]=useState<number|null>(null);
  const [codes,setCodes]=useState("");
  const [details,setDetails]=useState(emptyDetails);
  const [page,setPage]=useState(1);
  const [preview,setPreview]=useState<TemplatePreview|null>(null);
  const [offset,setOffset]=useState(0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const running=useRef(false);
  const stores=useQuery({queryKey:["stores"],enabled:!!remote,queryFn:({signal})=>remote!.stores(signal)});
  const list=useQuery({queryKey:["registered-templates",store],enabled:!!remote&&!!store,queryFn:({signal})=>remote!.templates(store,signal)});
  const model=list.data?.find(item=>item.id===selected);
  const docs=useQuery({queryKey:["template-documents",store,selected,offset],enabled:!!remote&&!!model,queryFn:({signal})=>remote!.templateDocuments(selected!,store,offset,signal)});
  function reset(){setPreview(null);setNotice("");setError("");}
  function select(id:number|null){setSelected(id);setOffset(0);setCodes("");setDetails(emptyDetails());setPage(1);reset();}
  function selection():TemplateSelection{
    const values=split(codes);
    if(!values.length||values.length>100||values.some(code=>!/^\d{1,40}$/.test(code))||new Set(values).size!==values.length)throw new Error("Informe de 1 a 100 códigos internos completos e distintos.");
    if(model?.kind==="divergencia"&&values.length!==1)throw new Error("Selecione um único chamado para divergência.");
    return {store,codes:values,...(model?.kind==="divergencia"?{details,page}:{})};
  }
  async function run(action:()=>Promise<void>){
    if(running.current)return;
    running.current=true;setBusy(true);setError("");setNotice("");
    try{await action();}catch(e){setError((e as Error).message);}finally{running.current=false;setBusy(false);}
  }
  return <div className="stack"><h1>Versões de modelos e emissões</h1>
    <p className="muted">Cadastre apenas XLSX institucionais autorizados. O arquivo original e o mapa de células ficam vinculados a uma versão imutável.</p>
    <label>Loja<select aria-label="Loja" value={store} disabled={busy} onChange={e=>{setStore(e.target.value);select(null);setFile(null);}}>
      {identity?.stores.map(code=><option key={code} value={code}>{stores.data?.find(item=>item.code===code)?.name??code}</option>)}</select></label>
    {identity?.role==="admin"&&<form className="panel stack" onSubmit={e=>{e.preventDefault();void run(async()=>{
      if(!file||!store||!label.trim()||!split(ranges).length)throw new Error("Preencha o cadastro.");
      if(file.size>5_000_000)throw new Error("Modelo deve ter até 5 MB.");
      const saved=await remote!.registerTemplate(store,kind,label.trim(),split(ranges.toUpperCase()),file);
      await client.invalidateQueries({queryKey:["registered-templates",store]});select(saved.id);setNotice("Versão "+saved.version+" registrada.");
    });}}>
      <h2>Registrar modelo</h2><fieldset className="filter-grid" disabled={busy}>
      <label>Tipo<select aria-label="Tipo" value={kind} onChange={e=>setKind(e.target.value as TemplateKind)}>{Object.entries(kinds).map(([key,value])=><option key={key} value={key}>{value}</option>)}</select></label>
      <label>Nome do modelo<input required maxLength={120} value={label} onChange={e=>setLabel(e.target.value)}/></label>
      <label>Arquivo XLSX<input required type="file" accept=".xlsx" onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
      <label>Intervalos autorizados<textarea required maxLength={6000} value={ranges} onChange={e=>setRanges(e.target.value)} placeholder="E5 H5 E6 ou intervalos explícitos"/></label></fieldset>
      <label><input type="checkbox" required disabled={busy}/> Confirmo a autorização do arquivo e das células indicadas.</label>
      <button className="primary" disabled={busy||!store||!file}>Registrar versão</button>
    </form>}
    <QueryState loading={list.isFetching} error={list.error} retry={()=>void list.refetch()}/>
    <label>Versão registrada<select aria-label="Versão registrada" disabled={busy} value={selected??""} onChange={e=>select(e.target.value?Number(e.target.value):null)}>
      <option value="">Selecione</option>{list.data?.map(item=><option key={item.id} value={item.id}>{kinds[item.kind]} · {item.label} · v{item.version}</option>)}</select></label>
    {model&&<section className="panel stack"><h2>{model.label} · v{model.version}</h2>
      <p>SHA-256: <code style={{overflowWrap:"anywhere"}}>{model.sha256}</code></p>
      <details><summary>Células autorizadas</summary><p>{model.ranges.join(", ")}</p></details>
      {identity?.role!=="viewer"&&<><h3>Preparar emissão</h3><fieldset className="stack" disabled={busy}>
        <label>Códigos internos completos dos chamados<textarea value={codes} onChange={e=>{setCodes(e.target.value);reset();}}/></label><Link to="/chamados">Consultar chamados</Link>
        {model.kind==="divergencia"&&<><div className="filter-grid">
          {([["store_name","Nome da loja"],["manager","Gerente"],["responsible","Responsável"],["supplier","Fornecedor"],["invoices","Notas fiscais"]] as const).map(([key,title])=><label key={key}>{title}<input value={details[key]} onChange={e=>{setDetails({...details,[key]:e.target.value});reset();}}/></label>)}
          <label>Página do documento<input type="number" min={1} max={834} value={page} onChange={e=>{setPage(Number(e.target.value));reset();}}/></label></div>
          {details.quantities.map((quantity,i)=><fieldset key={i} className="filter-grid"><legend>Item {i+1}</legend>{([["expected","Esperada"],["received","Recebida"],["difference","Diferença"]] as const).map(([key,title])=><label key={key}>{title}<input value={quantity[key]} onChange={e=>{setDetails({...details,quantities:details.quantities.map((q,j)=>i===j?{...q,[key]:e.target.value}:q)});reset();}}/></label>)}
          <button disabled={details.quantities.length<=1} onClick={()=>{setDetails({...details,quantities:details.quantities.filter((_,j)=>j!==i)});reset();}}>Remover item {i+1}</button></fieldset>)}
          <button disabled={details.quantities.length>=12} onClick={()=>{setDetails({...details,quantities:[...details.quantities,{expected:"",received:"",difference:""}]});reset();}}>Adicionar item</button></>}
        <button onClick={()=>void run(async()=>{setPreview(null);setPreview(await remote!.previewTemplate(model.id,selection()));})}>Analisar emissão</button>
      </fieldset>
      {preview&&<div className="stack"><h3>Prévia da emissão</h3><p>Chamados: {preview.records.map(r=>r.code).join(", ")}</p>
        {preview.inserted!==undefined&&<p>Novos: {preview.inserted} · Alterações: {preview.updated}</p>}
        {preview.blocks!==undefined&&<details><summary>Blocos previstos</summary><pre style={{whiteSpace:"pre-wrap"}}>{show(preview.blocks)}</pre></details>}
        {!!preview.changes?.length&&<div className="table-wrap"><table><thead><tr><th>Célula</th><th>Antes</th><th>Depois</th></tr></thead><tbody>{preview.changes.map(c=><tr key={c.cell}><td>{c.cell}</td><td>{show(c.before)}</td><td>{show(c.after)}</td></tr>)}</tbody></table></div>}
        {preview.warnings.map((warning,i)=><p key={i}>{show(warning)}</p>)}
        {model.kind==="consolidacao"&&((preview.updated??0)>0||!preview.inserted)&&<p role="status">Use a triagem oficial para alterações de situação. A emissão versionada exige novos registros.</p>}
        <button className="primary" disabled={busy||(model.kind==="consolidacao"&&((preview.updated??0)>0||!preview.inserted))} onClick={()=>void run(async()=>{
          const doc=await remote!.issueTemplate(model.id,{...selection(),expected:preview.fingerprint});
          await client.invalidateQueries({queryKey:["template-documents",store,selected]});setNotice("Documento "+doc.id+" emitido. Baixe no histórico.");
        })}>Confirmar emissão XLSX</button></div>}</>}
      <h3>Histórico de emissões</h3>
      <QueryState loading={docs.isFetching} error={docs.error} retry={()=>void docs.refetch()}/>
      {docs.data?.records.length===0&&<p>Nenhuma emissão registrada.</p>}
      {docs.data?.records.map(doc=><div key={doc.id} className="panel stack"><p>Documento {doc.id} · {new Date(doc.created_at).toLocaleString("pt-BR")} · {doc.records.length} chamado(s)</p><p>SHA-256: <code style={{overflowWrap:"anywhere"}}>{doc.sha256}</code></p>
        <button disabled={busy} onClick={()=>void run(async()=>downloadXlsx(await remote!.downloadTemplateDocument(model.id,doc.id,store),"documento-"+doc.id+".xlsx"))}>Baixar documento {doc.id}</button></div>)}
      <div className="actions"><button disabled={busy||!offset} onClick={()=>setOffset(offset-100)}>Anterior</button><button disabled={busy||docs.data?.next==null} onClick={()=>setOffset(docs.data!.next!)}>Próxima</button></div>
    </section>}
    {notice&&<p role="status">{notice}</p>}{error&&<p role="alert" className="error">{error}</p>}
  </div>;
}
