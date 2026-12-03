import { useState } from "react";
import { useWorkspace } from "../hooks/workspace";
import type { Occurrence } from "../domain/types";
import { demo } from "../services/api";

export function StatusWorkbook({record,storeNames = {}}:{record?:Occurrence;storeNames?:Record<string,string>}) {
  const {remote,identity}=useWorkspace();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [manual,setManual]=useState(false);
  if (demo || !remote || !identity || identity.role === "viewer" || (record && !record.items.length)) return null;
  return <details><summary>{record ? "Atualizar situação no Excel original" : "Atualizar situações da loja no Excel original"}</summary>
    <form className="stack" onSubmit={async e=>{
      e.preventDefault();
      if(busy) return;
      const data=new FormData(e.currentTarget);
      setBusy(true);setMessage("");
      try {
        const file=data.get("file") as File;
        const blob=record
          ? await remote.copyStatusWorkbook(file, manual ? Number(data.get("row")) : null, record, manual ? String(data.get("plu")) : null)
          : await remote.copyStoreStatuses(file,String(data.get("store")));
        const url=URL.createObjectURL(blob);
        const a=document.createElement("a");a.href=url;a.download="consolidacao-atualizada.xlsx";a.click();
        window.setTimeout(()=>URL.revokeObjectURL(url),1000);setMessage("Cópia gerada. Confira os resultados no Excel antes de enviar.");
      } catch(error){setMessage((error as Error).message);} finally {setBusy(false);}
    }}>
      <label>Planilha de referência<input required name="file" type="file" accept=".xlsx"/></label>
      {!record && <label>Loja de destino<select required name="store" defaultValue={identity.stores.length === 1 ? identity.stores[0] : ""}>
        <option value="">Selecione a loja</option>
        {identity.stores.map(store=><option key={store} value={store}>{storeNames[store] ?? store}</option>)}
      </select></label>}
      <p>Localiza as linhas pelo chamado, loja e PLU. Altera somente a situação na coluna L da cópia. Não adiciona chamados ou produtos que ainda não estejam na planilha.</p>
      {record && <label className="checkbox"><input type="checkbox" checked={manual} disabled={busy} onChange={e=>setManual(e.target.checked)}/> Escolher uma linha manualmente</label>}
      {record && manual && <>
        <label>Linha na consolidação<input required name="row" type="number" min={8} max={100000}/></label>
        <label>Produto<select name="plu">{[...new Set(record.items.map(i=>i.code))].map(p=><option key={p}>{p}</option>)}</select></label>
      </>}
      <button disabled={busy}>{busy ? "Gerando cópia…" : !record ? "Gerar cópia com situações da loja" : manual ? "Atualizar linha selecionada" : "Atualizar todas as linhas deste chamado"}</button>
      {message&&<p role="status">{message}</p>}
    </form>
  </details>;
}
