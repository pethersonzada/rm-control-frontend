import { lazy, Suspense, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import type { Identity } from "./domain/types";
import { WorkspaceContext } from "./hooks/workspace";
import { Dashboard } from "./pages/Dashboard";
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

const Daily = lazy(() => import("./pages/Daily"));
const pages = [
  ["/", "Hoje"],
  ["/chamados", "Chamados"],
  ["/importar", "Importar planilha"],
  ...(!demo ? [["/recebimento","Recebimento diário"]] : []),
  ["/fornecedores", "Fornecedores conferidos"],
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
            {pages
              .filter(
                ([path]) =>
                  path !== "/importar" || canImport,
              )
              .map(([path, label]) => (
                <NavLink key={path} to={path} end className="nav-link" onClick={() => setMenuOpen(false)}>
                  {label === "Fornecedores conferidos" ? <>Fornecedores<span className="sr-only"> conferidos</span></> : label}
                </NavLink>
              ))}
            <details className="management-nav">
              <summary>Gestão</summary>
              {[
                ["/inventarios","Inventários",true],
                ["/usuarios","Usuários",canAdmin],
                ["/lojas","Lojas",canManageStores],
                ["/catalogo","Catálogo",canManageStores],
                ["/configuracoes","Configurações",canManageStores],
              ].filter(([, , allowed]) => allowed).map(([path,label]) =>
                <NavLink key={String(path)} to={String(path)} className="nav-link" onClick={() => setMenuOpen(false)}>{label}</NavLink>
              )}
            </details>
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
            {pathname === "/" && <label className="store-context"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M3 10l2-6h14l2 6M4 10v10h16V10M3 10h18M9 20v-6h6v6"/></svg>Loja
              <select value={store} onChange={event => setStore(event.target.value)}>
                <option value="">Todas as lojas</option>
                {stores.data?.filter(item => item.active).map(item => <option key={item.code} value={item.code}>{item.name}</option>)}
              </select>
            </label>}
            {canImport && <Link className="primary new-ticket" to="/chamados/novo">Novo chamado</Link>}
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
          <Routes key={revision}>
            <Route path="/" element={<Dashboard key={store} store={store} />} />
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
          </Routes>
        </main>
      </div>
    </WorkspaceContext.Provider>
  );
}
