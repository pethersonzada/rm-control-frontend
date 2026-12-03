import { useState } from "react";
import { useWorkspace } from "../hooks/workspace";
import type { Occurrence } from "../domain/types";
import { demo } from "../services/api";

export function StatusWorkbook({record}:{record:Occurrence}) {
  const {remote}=useWorkspace();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  if (demo || !remote || !record.items.length) return null;
  return <details><summary>Atualizar situação no Excel original</summary>
    <form className="stack" onSubmit={async e=>{
      e.preventDefault();
      if(busy) return;
      const data=new FormData(e.currentTarget);
      setBusy(true);setMessage("");
      try {
        const blob=await remote.copyStatusWorkbook(data.get("file") as File, Number(data.get("row")), record,String(data.get("plu")));
        const url=URL.createObjectURL(blob);
        const a=document.createElement("a");a.href=url;a.download="consolidacao-atualizada.xlsx";a.click();
        window.setTimeout(()=>URL.revokeObjectURL(url),1000);setMessage("Cópia gerada.");
      } catch(error){setMessage((error as Error).message);} finally {setBusy(false);}
    }}>
      <label>Planilha de referência<input required name="file" type="file" accept=".xlsx"/></label>
      <label>Linha na consolidação<input required name="row" type="number" min={8} max={100000}/></label>
      <label>Produto<select name="plu">{[...new Set(record.items.map(i=>i.code))].map(p=><option key={p}>{p}</option>)}</select></label>
      <button disabled={busy}>Gerar cópia com a coluna L atualizada</button>
      {message&&<p role="status">{message}</p>}
    </form>
  </details>;
}
