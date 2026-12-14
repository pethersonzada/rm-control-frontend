import { lazy, Suspense, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import type { Identity } from "./domain/types";
import { WorkspaceContext } from "./hooks/workspace";
import { RouteBoundary } from "./components/RouteBoundary";
import { Dashboard } from "./pages/Dashboard";
import { InstitutionalTriage } from "./components/InstitutionalTriage";
import { InstitutionalWorkbook } from "./components/InstitutionalWorkbook";
import { ImportPage } from "./pages/Import";
import { Inventory } from "./pages/Inventory";
import { Records } from "./pages/Records";
import { api, demo } from "./services/api";
import { demoIdentity, demoOperations } from "./services/demoOperations";
import { demoReset } from "./services/demo";

const FirebaseGate =
  import.meta.env.MODE === "demo"
    ? null
    : lazy(() => import("./pages/FirebaseGate"));
const Users = lazy(() => import("./pages/Users"));
const Stores = lazy(() => import("./pages/Stores"));
const Settings = lazy(() => import("./pages/Settings"));
const Suppliers = lazy(() => import("./pages/Suppliers"));
const Catalog = lazy(() => import("./pages/Catalog"));
const NewTicket = lazy(() => import("./pages/Tickets"));

const FlvConverter = lazy(() => import("./features/flv/Converter"));
const flvPath = "/ferramentas/conversor-flv";

const Daily = lazy(() => import("./pages/Daily"));
const InstitutionalModels = lazy(() => import("./pages/InstitutionalModels"));
function NavigationIcon({path}:{path:string}) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
    {path==="/chamados"?<><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/></>:
      path==="/chamados/novo"?<><path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10zM13 3v7h7M8 14h8M12 11v6"/></>:
      path===flvPath?<><path d="M4 8h15l-4-4M20 16H5l4 4"/></>:
      path==="/planilha"?<><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M10 4v16"/></>:
      <><circle cx="12" cy="12" r="3"/><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1"/></>}
  </svg>;
}

const pages = [
  ["/chamados", "Operação / Chamados"],
  ["/chamados/novo", "Divergências"],
  ["/planilha", "Planilha institucional"],
  [flvPath, "Conversor FLV"],
  ["/gestao", "Configurações / Modelos"],
];

const demoSession = demo ? {
  remote: {...api(() => ""), ...demoOperations},
  identity: demoIdentity,
} : undefined;
type Session = { remote: ReturnType<typeof api>; identity: Identity; profile?: string };

export function App() {
  if (demo || !FirebaseGate) return <Workspace session={demoSession!} />;
  return (
    <Suspense fallback={<main role="status">Preparando autenticação…</main>}>
      <FirebaseGate>
        {(session, logout, refresh) => (
          <Workspace
            key={session.identity.subject}
            session={session}
            logout={logout}
            refresh={refresh}
          />
        )}
      </FirebaseGate>
    </Suspense>
  );
}

function Workspace({
  session,
  logout,
  refresh,
}: {
  session: Session | null;
  logout?: () => void;
  refresh?: () => void;
}) {
  const client = useQueryClient();
  const { pathname, search } = useLocation();
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  const [store,setStore] = useState("");
  const stores = useQuery({queryKey:["stores"], enabled:Boolean(session), queryFn:({signal}) => session!.remote.stores(signal)});
  const role = session && {admin:"Administrador",importer:"Operador",viewer:"Visualizador"}[session.identity.role];
  const canAdmin = session?.identity.role === "admin";
  const canManageStores = canAdmin && session?.identity.can_delegate_admin;
  const canImport = demo || session?.identity.role === "importer" || canAdmin;

  function resetDemo() {
    setError("");
    try {
      demoReset();
      setRevision((value) => value + 1);
      void client.invalidateQueries();
      setNotice("Demonstração restaurada.");
    } catch {
      setError("O navegador não permitiu limpar o armazenamento.");
    }
  }

  return (
    <WorkspaceContext.Provider
      value={session || { remote: null, identity: null }}
    >
      <div className="layout">
        <a href="#conteudo" className="skip-link">
          Ir para o conteúdo
        </a>
        <aside onKeyDown={event => {
          if (event.key === "Escape" && menuOpen) {setMenuOpen(false);menuButton.current?.focus();}
        }} onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false);
        }}>
          <div className="brand">
            <img className="brand-logo" src="/logo-mono-com-nome.png" alt="RM Control" />

          </div>
          <button ref={menuButton} className="nav-toggle" aria-expanded={menuOpen} aria-controls="workspace-navigation" onClick={() => setMenuOpen(open => !open)}>Menu</button>
          <nav id="workspace-navigation" data-open={menuOpen} aria-label="Navegação principal">
            {pages.filter(([path])=>!["/chamados/novo", flvPath].includes(path) || canImport).map(([path,label])=>{
              const active=path==="/chamados" ? ["/","/chamados","/importar","/recebimento","/fornecedores","/indicadores","/inventarios"].includes(pathname)
                : path==="/gestao" ? ["/gestao","/usuarios","/lojas","/catalogo","/configuracoes","/modelos"].includes(pathname) : pathname===path;
              return <Link key={path} to={path} className={"nav-link"+(active?" active":"")} aria-current={active?"page":undefined} onClick={()=>setMenuOpen(false)}><NavigationIcon path={path}/><span>{label}</span></Link>;
            })}
          <div className="aside-bottom">
            {demo ? (
              <button className="secondary" onClick={resetDemo}>
                Restaurar demonstração
              </button>
            ) : (
              <button className="secondary" onClick={logout}>
                Sair
              </button>
            )}
          </div>
          </nav>
        </aside>
        <main id="conteudo" tabIndex={-1}>
          <header className="workspace-header">
            {pathname === "/indicadores" && <label className="store-context"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M3 10l2-6h14l2 6M4 10v10h16V10M3 10h18M9 20v-6h6v6"/></svg>Loja
              <select value={store} onChange={event => setStore(event.target.value)}>
                <option value="">Todas as lojas</option>
                {stores.data?.filter(item => item.active).map(item => <option key={item.code} value={item.code}>{item.name}</option>)}
              </select>
            </label>}
            <span className="workspace-context">Recebimento de mercadorias</span>
            <details className="profile"><summary>Perfil</summary><div>
              <strong>{demo ? "Demonstração" : session?.profile}</strong><small>{role}</small>
            </div></details>
          </header>
          {demo && (
            <p className="demo-notice">
              Dados fictícios. As alterações ficam neste navegador.
            </p>
          )}
          {notice && (
            <p role="status" className="notice">
              {notice}
            </p>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {["/chamados","/importar","/chamados/novo","/recebimento","/fornecedores","/indicadores","/inventarios"].includes(pathname)&&
            <nav className="context-nav" aria-label="Atalhos da operação">
              {pathname==="/importar"||pathname==="/chamados/novo" ? <>
                <Link to="/importar" aria-current={pathname==="/importar"?"page":undefined}>Importar planilha</Link>
                <Link to="/chamados/novo" aria-current={pathname==="/chamados/novo"?"page":undefined}>Novo chamado</Link>
                <Link to="/chamados">Chamados</Link>
              </> : <>
                {pathname!=="/chamados"&&<Link to="/chamados">Chamados</Link>}
                {!demo&&<Link to="/recebimento" aria-current={pathname==="/recebimento"?"page":undefined}>Recebimento diário</Link>}
                <Link to="/fornecedores" aria-current={pathname==="/fornecedores"?"page":undefined}>Fornecedores conferidos</Link>
                <Link to="/indicadores" aria-current={pathname==="/indicadores"?"page":undefined}>Indicadores</Link>
                <Link to="/inventarios" aria-current={pathname==="/inventarios"?"page":undefined}>Inventários</Link>
              </>}
            </nav>}
          <RouteBoundary key={pathname+"-"+revision}><Routes key={revision}>
            <Route path="/" element={<Navigate to="/chamados" replace/>}/>
            <Route path="/indicadores" element={<Dashboard key={store} store={store} />} />
            <Route path="/planilha" element={<><div className="page-heading"><h1>Planilha institucional</h1></div>{canImport && !demo ? <><InstitutionalTriage storeNames={Object.fromEntries((stores.data??[]).map(s=>[s.code,s.name]))}/><InstitutionalWorkbook storeNames={Object.fromEntries((stores.data??[]).map(s=>[s.code,s.name]))}/></> : <p className="empty">{demo?"A consolidação institucional está disponível no ambiente operacional.":"Seu perfil possui acesso de consulta."}</p>}<Link to="/chamados">Consultar chamados</Link></>}/>
            <Route path="/gestao" element={<><h1>Configurações / Modelos</h1><section className="panel stack settings-index" aria-label="Administração"><h2>Organização</h2>{canAdmin&&<Link to="/usuarios">Usuários</Link>}{canManageStores&&<><Link to="/lojas">Lojas</Link><Link to="/catalogo">Catálogo</Link><Link to="/configuracoes">Configurações</Link></>}<h2>Modelos institucionais</h2><p className="muted">Selecione o arquivo oficial na emissão. O modelo original permanece intacto.</p><Link to="/planilha">Planilha institucional</Link>{!demo&&<Link to="/modelos">Versões de modelos e emissões</Link>}{canImport&&<Link to="/chamados/novo">Documento de divergências</Link>}</section></>}/>
            {!demo&&<Route path="/modelos" element={<Suspense fallback={<p role="status">Carregando modelos…</p>}><InstitutionalModels/></Suspense>}/>}
            <Route path={flvPath} element={canImport ? <Suspense fallback={<p role="status">Carregando conversor…</p>}><FlvConverter /></Suspense> : <Navigate to="/chamados" replace />} />
            <Route path="/chamados" element={<Records key={pathname + search} />} />
            <Route path="/chamados/novo" element={canImport ? <Suspense fallback={<p role="status">Carregando formulário…</p>}><NewTicket /></Suspense> : <Navigate to="/chamados" replace />} />
            <Route path="/configuracoes" element={canManageStores ? <Suspense fallback={<p role="status">Carregando configurações…</p>}><Settings /></Suspense> : <Navigate to="/" replace />} />
            {!demo && <Route path="/recebimento" element={<Suspense fallback={<p role="status">Carregando recebimento…</p>}><Daily/></Suspense>}/>}
            <Route path="/fornecedores" element={session ? <Suspense fallback={<p role="status">Carregando conferências…</p>}><Suppliers /></Suspense> : <Navigate to="/" replace />} />
            <Route path="/catalogo" element={canManageStores ? <Suspense fallback={<p role="status">Carregando catálogo…</p>}><Catalog /></Suspense> : <Navigate to="/" replace />} />
            <Route path="/lojas" element={canManageStores ? <Suspense fallback={<p role="status">Carregando lojas…</p>}><Stores refresh={refresh ?? (() => {})} /></Suspense> : <Navigate to="/" replace />} />
            <Route
              path="/importar"
              element={canImport ? <ImportPage /> : <Navigate to="/" replace />}
            />
            <Route path="/inventarios" element={<Inventory />} />
            <Route
              path="/usuarios"
              element={
                canAdmin ? (
                  <Suspense
                    fallback={<p role="status">Carregando usuários…</p>}
                  >
                    <Users />
                  </Suspense>
                ) : (
                  <Navigate to="/" replace />
                )
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes></RouteBoundary>
        </main>
      </div>
    </WorkspaceContext.Provider>
  );
}
