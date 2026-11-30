import { useEffect, useState } from "react";
export function QueryState({
  loading,
  error,
  retry,
}: {
  loading: boolean;
  error: Error | null;
  retry: () => void;
}) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!loading) return;
    const timer = window.setTimeout(() => setSlow(true), 4500);
    return () => window.clearTimeout(timer);
  }, [loading]);
  if (loading)
    return (
      <div className="skeleton" role="status">
        {slow ? "A solicitação está demorando. O servidor pode estar iniciando." : "Carregando…"}
      </div>
    );
  if (!error) return null;
  return (
    <div className="error">
      <p role="alert">{error.message}</p>
      <button className="secondary" onClick={retry}>
        Tentar novamente
      </button>
    </div>
  );
}
