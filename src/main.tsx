import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { demo, demoPath } from "./services/api";
import { App } from "./App";
import "./styles.css";

const client = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 15_000 } },
});

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <BrowserRouter basename={demoPath ? "/demo" : undefined}>
      <App />
    </BrowserRouter>
  </QueryClientProvider>,
);

if (import.meta.env.PROD && demo && "serviceWorker" in navigator) {
  const script = demoPath ? "/demo/demo-offline.js" : "/demo-offline.js";
  void navigator.serviceWorker.register(script, {scope: demoPath ? "/demo/" : "/"}).catch(() => {
    // The local dataset still works when the browser blocks service workers.
  });
}
