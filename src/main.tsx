import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { demo, demoPath } from "./services/api";
import { App } from "./App";
import "./styles.css";
import "./ui-polish.css";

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
  void navigator.serviceWorker.register("/demo-offline.js", {scope: demoPath ? "/demo" : "/"}).catch(() => {
    // The local dataset still works when the browser blocks service workers.
  });
}
