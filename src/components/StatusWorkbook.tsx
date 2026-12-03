import { useState } from "react";
import { useWorkspace } from "../hooks/workspace";
import type { Occurrence } from "../domain/types";
import { demo } from "../services/api";

export function StatusWorkbook({record}:{record:Occurrence}) {
  const {remote}=useWorkspace();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [manual,setManual]=useState(false);
  if (demo || !remote || !record.items.length) return null;
  return <details><summary>Atualizar situação no Excel original</summary>
    <form className="stack" onSubmit={async e=>{
      e.preventDefault();
      if(busy) return;
      const data=new FormData(e.currentTarget);
      setBusy(true);setMessage("");
      try {
        const blob=await remote.copyStatusWorkbook(data.get("file") as File, manual ? Number(data.get("row")) : null, record, manual ? String(data.get("plu")) : null);
        const url=URL.createObjectURL(blob);
        const a=document.createElement("a");a.href=url;a.download="consolidacao-atualizada.xlsx";a.click();
        window.setTimeout(()=>URL.revokeObjectURL(url),1000);setMessage("Cópia gerada. Confira os resultados no Excel antes de enviar.");
      } catch(error){setMessage((error as Error).message);} finally {setBusy(false);}
    }}>
      <label>Planilha de referência<input required name="file" type="file" accept=".xlsx"/></label>
      <p>Localiza as linhas pelo chamado, loja e PLU. Altera somente a situação na coluna L da cópia.</p>
      <label><input type="checkbox" checked={manual} disabled={busy} onChange={e=>setManual(e.target.checked)}/> Escolher uma linha manualmente</label>
      {manual && <>
        <label>Linha na consolidação<input required name="row" type="number" min={8} max={100000}/></label>
        <label>Produto<select name="plu">{[...new Set(record.items.map(i=>i.code))].map(p=><option key={p}>{p}</option>)}</select></label>
      </>}
      <button disabled={busy}>{busy ? "Gerando cópia…" : manual ? "Atualizar linha selecionada" : "Atualizar todas as linhas deste chamado"}</button>
      {message&&<p role="status">{message}</p>}
    </form>
  </details>;
}
