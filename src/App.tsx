import { lazy, Suspense, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import type { Identity } from "./domain/types";
import { WorkspaceContext } from "./hooks/workspace";
import { Dashboard } from "./pages/Dashboard";
import { ImportPage } from "./pages/Import";
import { Inventory } from "./pages/Inventory";
import { Records } from "./pages/Records";
import { type api, demo } from "./services/api";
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

const pages = [
  ["/", "Visão geral"],
  ["/chamados", "Chamados"],
  ["/importar", "Importar dados"],
  ["/inventarios", "Inventários"],
  ["/fornecedores", "Fornecedores conferidos"],
  ["/usuarios", "Usuários"],
  ["/lojas", "Lojas"],
  ["/catalogo", "Catálogo"],
  ["/configuracoes", "Configurações"],
];

type Session = { remote: ReturnType<typeof api>; identity: Identity };

export function App() {
  if (demo || !FirebaseGate) return <Workspace session={null} />;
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
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  const canAdmin = session?.identity.role === "admin";
  const canManageStores = canAdmin && session?.identity.can_delegate_admin;
  const canImport = demo || session?.identity.role === "importer" || canAdmin;

  function resetDemo() {
    setError("");
    try {
      demoReset();
      setRevision((value) => value + 1);
      void client.invalidateQueries();
      setNotice("Demonstração limpa.");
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
        <aside>
          <div className="brand">
            <img className="brand-logo" src="/logo-mono-com-nome.png" alt="RM Control" />
            <small>Operações logísticas</small><span className="workspace-label" aria-hidden="true"><svg viewBox="0 0 120 24" width="120" height="24" fill="none"><path d="M1 2v20M5 2v20M11 2v20M14 2v20M22 2v20M27 2v20M30 2v20M39 2v20M43 2v20M50 2v20M56 2v20M60 2v20M69 2v20M77 2v20M80 2v20M88 2v20M94 2v20M103 2v20M107 2v20M116 2v20" stroke="currentColor" strokeWidth="2"/></svg></span>
          </div>
          <nav aria-label="Navegação principal">
            {pages
              .filter(
                ([path]) =>
                  (path !== "/importar" || canImport) &&
                  (path !== "/usuarios" || canAdmin) &&
                  (path !== "/fornecedores" || !demo) &&
                  ((path !== "/lojas" && path !== "/catalogo" && path !== "/configuracoes") || canManageStores),
              )
              .map(([path, label]) => (
                <NavLink key={path} to={path} end className="nav-link">
                  {label}
                </NavLink>
              ))}
          </nav>
          <div className="aside-bottom">
            {demo ? (
              <button className="secondary" onClick={resetDemo}>
                Limpar demonstração
              </button>
            ) : (
              <button className="secondary" onClick={logout}>
                Sair
              </button>
            )}
          </div>
        </aside>
        <main id="conteudo" tabIndex={-1}>
          <header className="workspace-header">
            <span>
              {demo ? "Demonstração" : session?.identity.organization}
            </span>
            {session && (
              <span>
                {session.identity.subject} · {session.identity.role}
              </span>
            )}
          </header>
          {demo && (
            <p className="demo-notice">
              Use os cenários sintéticos. O progresso fica neste navegador e
              pode ser limpo a qualquer momento.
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
            <Route path="/" element={<Dashboard canImport={canImport} />} />
            <Route path="/chamados" element={<Records />} />
            <Route path="/chamados/novo" element={!demo && canImport ? <Suspense fallback={<p role="status">Carregando formulário…</p>}><NewTicket /></Suspense> : <Navigate to="/chamados" replace />} />
            <Route path="/configuracoes" element={canManageStores ? <Suspense fallback={<p role="status">Carregando configurações…</p>}><Settings /></Suspense> : <Navigate to="/" replace />} />
            <Route path="/fornecedores" element={!demo && session ? <Suspense fallback={<p role="status">Carregando conferências…</p>}><Suppliers /></Suspense> : <Navigate to="/" replace />} />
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
