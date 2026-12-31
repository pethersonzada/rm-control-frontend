import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  onAuthStateChanged,
  sendEmailVerification,
  signOut,
  type Auth,
  type User,
} from "@firebase/auth";
import { api, ApiError } from "../services/api";
import { firebaseAuth } from "../services/firebase";
import type { Identity } from "../domain/types";
import { AccessLayout, FirebaseAccess } from "./FirebaseAccess";

const preparationMessages = [
  "Iniciando conferência de cargas",
  "Preparando chamados e divergências",
  "Organizando informações de recebimento",
  "Conectando ao ambiente de operações",
  "Conferindo permissões de acesso",
  "Carregando o painel de operações",
  "Preparando a fila de ocorrências",
  "Organizando dados das lojas",
  "Consultando registros de cargas",
  "Preparando a análise de divergências",
  "Carregando informações dos centros de distribuição",
  "Organizando o histórico de chamados",
  "Preparando a consulta de produtos",
  "Carregando informações de fornecedores",
  "Organizando relatórios operacionais",
  "Preparando o acompanhamento de pendências",
  "Conectando os módulos de recebimento",
  "Preparando a conferência de mercadorias",
  "Organizando os dados de inventário",
  "Carregando ferramentas de consolidação",
  "Preparando a revisão das planilhas",
  "Consultando as configurações da operação",
  "Organizando informações de transporte",
  "Preparando seu espaço de trabalho",
] as const;

export function PreparationMessage() {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setIndex(current => (current + 1) % preparationMessages.length), 4500);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <>
      <h1 id="access-title">{preparationMessages[index]}</h1>
      <p role="status" className="access-feedback">
        Aguarde enquanto conectamos você ao RM Control. O primeiro acesso pode demorar até um minuto.
      </p>
    </>
  );
}

type Session = { remote: ReturnType<typeof api>; identity: Identity; profile?: string };

let authInstance: Auth | undefined;

export default function FirebaseGate({
  children,
}: {
  children: (session: Session, logout: () => void, refresh: () => void) => ReactNode;
}) {
  const client = useQueryClient();
  const [auth, setAuth] = useState<Auth>();
  const [fatal, setFatal] = useState("");
  const [user, setUser] = useState<User | null>();
  const [authorized, setAuthorized] = useState<Session | null>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [requestNotice, setRequestNotice] = useState("");
  const [attempt, setAttempt] = useState(0);
  const uid = useRef<string | null>(null);
  const pending = useRef<AbortController | null>(null);

  function logout() {
    if (!auth) return;
    pending.current?.abort();
    client.clear();
    setAuthorized(null);
    setUser(null);
    setError("");
    void signOut(auth).catch(() => setError("Falha ao sair. Tente novamente."));
  }

  useEffect(() => {
    try {
      authInstance ??= firebaseAuth();
      setAuth(authInstance);
    } catch (caught) {
      setFatal((caught as Error).message);
    }
  }, []);

  useEffect(() => {
    if (!auth) return;
    let active: AbortController | null = null;
    let mounted = true;
    const unsubscribe = onAuthStateChanged(auth, (current) => {
      active?.abort();
      setUser(current);
      if (uid.current !== (current?.uid ?? null)) {
        uid.current = current?.uid ?? null;
        setRequestNotice("");
        client.clear();
        setAuthorized(null);
      }
      if (!current) {
        setChecking(false);
        return;
      }
      const operation = new AbortController();
      active = operation;
      pending.current = operation;
      setChecking(true);
      setError("");
      const remote = api(
        (force) => {
          if (auth.currentUser?.uid !== current.uid) throw new ApiError(401);
          return current.getIdToken(force);
        },
        (error) => {
          if (!mounted || auth.currentUser?.uid !== current.uid) return;
          client.clear();
          setAuthorized(null);
          setError(error.message);
          if (error.status === 401) void signOut(auth).catch(() => {});
        },
      );
      void remote
        .me(operation.signal)
        .then((identity) => {
          if (!operation.signal.aborted) {
            setAuthorized((previous) => {
              if (
                previous &&
                (previous.identity.role !== identity.role ||
                  previous.identity.organization !== identity.organization ||
                  previous.identity.stores.join("|") !==
                    identity.stores.join("|"))
              )
                client.clear();
              return { identity, remote };
            });
          }
        })
        .catch((caught) => {
          if (!operation.signal.aborted) {
            client.clear();
            setAuthorized(null);
            if (caught instanceof ApiError && caught.status === 403) {
              void remote.requestAccess().then(response=>{
                if(!operation.signal.aborted && auth.currentUser?.uid===current.uid) setRequestNotice(response.status==="pending"?"Solicitação registrada. Aguarde a aprovação.":response.status==="rejected"?"Acesso recusado ou desativado. Consulte o administrador.":"Conta vinculada. Verifique o acesso novamente.");
              }).catch(()=>{});
            }
            setError(
              caught instanceof ApiError
                ? caught.message
                : "Falha ao verificar o acesso. Tente novamente.",
            );
          }
        })
        .finally(() => {
          if (!operation.signal.aborted) setChecking(false);
        });
    });
    return () => {
      mounted = false;
      active?.abort();
      unsubscribe();
    };
  }, [auth, attempt, client]);

  if (authorized && user) return children({...authorized, profile:user.emailVerified ? user.email ?? undefined : undefined}, logout, () => setAttempt(value => value + 1));
  return (
    <AccessLayout>
      {fatal ? (
        <>
          <h1 id="access-title">Acesso indisponível</h1>
          <p role="alert" className="access-feedback error">
            {fatal}
          </p>
        </>
      ) : user === undefined || checking || !auth ? (
        <>
          <PreparationMessage />
        </>
      ) : user ? (
        <>
          <header className="access-heading">
            <h1 id="access-title">Acesso pendente</h1>
            <p>
              Solicite acesso para que o administrador possa liberar seu perfil e suas lojas. O UID também pode ser compartilhado diretamente com o responsável.
            </p>
          </header>
          {error && (
            <p role="alert" className="access-feedback error">
              {error}
            </p>
          )}
          {user.email && <p>{user.email}</p>}
          <details className="access-uid">
            <summary>Detalhes técnicos</summary>
            <code className="user-uid">{user.uid}</code>
          </details>
          {requestNotice && <p role="status" className="notice">{requestNotice}</p>}
          <div className="access-actions">
            {user.email && !user.emailVerified && <button disabled={requesting} onClick={async () => {
              setRequesting(true);
              try {
                await sendEmailVerification(user);
                setRequestNotice("Link enviado. Confirme o e-mail e depois clique em Solicitar acesso.");
              } catch {
                setRequestNotice("Não foi possível enviar o link. Aguarde e tente novamente.");
              } finally { setRequesting(false); }
            }}>Enviar link de confirmação</button>}
            <button disabled={requesting} onClick={async () => {
              setRequesting(true); setRequestNotice("");
              try {
                const current = user;
                const remote = api(force => {
                  if (auth.currentUser?.uid !== current.uid) throw new ApiError(401);
                  return current.getIdToken(force);
                });
                if (!current.emailVerified) await current.getIdToken(true);
                const response = await remote.requestAccess();
                if (auth.currentUser?.uid === current.uid) setRequestNotice(response.status === "pending" ? "Solicitação enviada. Aguarde a aprovação." : response.status === "approved" ? "Conta vinculada. Verifique o acesso novamente." : "Solicitação recusada ou conta desativada. Consulte o administrador.");
              } catch (caught) { setRequestNotice((caught as Error).message); }
              finally { setRequesting(false); }
            }}>{requesting ? "Enviando…" : "Solicitar acesso"}</button>
            <button
              className="primary"
              onClick={() => setAttempt((value) => value + 1)}
            >
              Verificar acesso novamente
            </button>
            <button onClick={logout}>Sair</button>
          </div>
        </>
      ) : (
        <>
          {error && (
            <p role="alert" className="access-feedback error">
              {error}
            </p>
          )}
          <FirebaseAccess auth={auth} />
        </>
      )}
    </AccessLayout>
  );
}
