import {Link} from "react-router-dom";
import {useWorkspace} from "../hooks/workspace";
import type {Occurrence} from "../domain/types";
import {demo} from "../services/api";

export function StatusWorkbook({record}:{record?:Occurrence;storeNames?:Record<string,string>}) {
  const {remote,identity}=useWorkspace();
  if(demo||!remote||!identity||identity.role==="viewer"||(record&&!record.items.length))return null;
  return <Link to="/planilha">Atualizar situação no Excel com conferência individual</Link>;
}
