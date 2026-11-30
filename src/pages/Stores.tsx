import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useWorkspace } from "../hooks/workspace";
import { QueryState } from "../components/QueryState";
import type { Store } from "../domain/types";

const empty: Store = {code: "", name: "", active: true};
export default function Stores({ refresh }: {refresh: () => void}) {
  const {remote} = useWorkspace();
  const client = useQueryClient();
  const [draft, setDraft] = useState<Store>(empty);
  const [editing, setEditing] = useState<string>();
  const [search, setSearch] = useState("");
  const query = useQuery({queryKey: ["stores"], queryFn: ({signal}) => remote!.stores(signal)});
  const save = useMutation({mutationFn: (store: Store) => remote!.saveStore(store, editing), onSuccess: async () => {
    setDraft(empty);
    setEditing(undefined);
    await client.invalidateQueries();
    refresh();
  }});
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.active && !window.confirm("Desativar esta loja? Os usuários perderão acesso, mas o histórico será preservado.")) return;
    if (editing && Number(draft.code) !== Number(editing) &&
      !window.confirm(`Trocar o código da loja de ${editing} para ${draft.code}? O histórico e os acessos passam a usar o novo código. Atualize também suas planilhas.`)) return;
    save.mutate({...draft, name: draft.name.trim()});
  }
  return <>
    <h1>Lojas</h1>
    <form className="panel stack" onSubmit={submit}>
      <h2>{editing ? "Editar loja" : "Cadastrar loja"}</h2>
      <div className="filter-grid">
        <label>Código da loja<input required pattern="[0-9]{1,12}" inputMode="numeric" value={draft.code} onChange={e => setDraft({...draft, code:e.target.value})}/></label>
        <label>Nome da loja<input required maxLength={200} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
      </div>
      <p className="muted">Use o código que sua operação usa nas planilhas, por exemplo 19.</p>
      <label className="checkbox"><input type="checkbox" checked={draft.active} onChange={e=>setDraft({...draft,active:e.target.checked})}/>Loja ativa</label>
      <div className="actions">
        <button className="primary" disabled={save.isPending}>Salvar loja</button>
        {editing && <button type="button" onClick={()=>{setDraft(empty);setEditing(undefined);save.reset();}}>Cancelar</button>}
      </div>
      {save.error && <p role="alert" className="error">{save.error.message}</p>}
      {save.isSuccess && <p role="status" className="notice">Loja salva.</p>}
    </form>
    <section className="panel stack">
      <h2>Lojas cadastradas</h2>
      <label>Pesquisar loja<input value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <QueryState loading={query.isPending} error={query.error} retry={()=>void query.refetch()}/>
      <div className="table-wrap">
        <table><thead><tr><th scope="col">Código</th><th scope="col">Nome</th><th scope="col">Situação</th><th scope="col">Ações</th></tr></thead>
        <tbody>{query.data?.filter(s=>(s.code+" "+s.name).toLowerCase().includes(search.toLowerCase())).map(s=><tr key={s.code}><td>{s.code}</td><td>{s.name}</td><td>{s.active?"Ativa":"Desativada"}</td><td><button onClick={()=>{setDraft(s);setEditing(s.code);save.reset();}}>Editar</button></td></tr>)}</tbody></table>
      </div>
    </section>
  </>;
}
