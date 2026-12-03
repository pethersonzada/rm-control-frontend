import { pending, statusLabel } from "../domain/types";

/** Visual tone is presentation only; never infer item approval from completion. */
export function statusTone(status:string) {
  if(status==="APROVADO") return "approved";
  if(status==="FINALIZADO") return "completed";
  if(status==="REPROVADO"||status==="DIVERGENTE"||status==="FORA DO PRAZO") return "rejected";
  return pending.has(status) ? "pending" : "closed";
}
export function StatusBadge({status}:{status:string}) {
  return <span className="status" data-tone={statusTone(status)}>{statusLabel(status)}</span>;
}
