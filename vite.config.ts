import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";

function offlineDemo(): Plugin {
  return {
    name: "rm-control-offline-demo",
    apply: "build",
    generateBundle(_, bundle) {
      const paths = Object.keys(bundle).filter(path => !path.endsWith(".map")).sort();
      const version = createHash("sha256").update(paths.join("\n")).digest("hex").slice(0, 12);
      const assets = ["/index.html", ...paths.filter(path => path !== "index.html").map(path => "/" + path), "/logo-mono-com-nome.png", "/logo-color.png"];
      const source = `
        const scopeKey = new URL(self.registration.scope).pathname === "/" ? "root" : "demo";
        const cachePrefix = "rm-demo-app-" + scopeKey + "-";
        const cacheName = cachePrefix + "${version}";
        const assets = ${JSON.stringify(assets)};
        const scopePath = new URL(self.registration.scope).pathname;
        const scope = scopePath.endsWith("/") ? scopePath.slice(0,-1) : scopePath;
        const routes = new Set(["/", "/chamados", "/chamados/novo", "/importar", "/fornecedores", "/inventarios", "/usuarios", "/gestao", "/planilha", "/indicadores", "/lojas", "/catalogo", "/configuracoes", "/ferramentas/conversor-flv"]
          .map(route => scope + route));
        if (scope) routes.add(scope);
        self.addEventListener("install", event => {
          event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)).then(() => self.skipWaiting()));
        });
        self.addEventListener("activate", event => {
          event.waitUntil(caches.keys().then(keys => Promise.all(keys
            .filter(key => key.startsWith(cachePrefix) && key !== cacheName)
            .map(key => caches.delete(key)))).then(() => self.clients.claim()));
        });
        self.addEventListener("fetch", event => {
          const url = new URL(event.request.url);
          if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
          if (event.request.mode === "navigate" && routes.has(url.pathname)) {
            event.respondWith(caches.open(cacheName).then(cache => cache.match("/index.html", {ignoreVary:true}))
              .then(response => response || fetch(event.request)));
          } else if (assets.includes(url.pathname)) {
            event.respondWith(caches.open(cacheName).then(cache => cache.match(url.pathname, {ignoreVary:true}))
              .then(response => response || fetch(event.request)));
          }
        });
      `;
      this.emitFile({type:"asset", fileName:"demo/demo-offline.js", source});
      this.emitFile({type:"asset", fileName:"demo-offline.js", source});
    },
  };
}

export default defineConfig({plugins:[react(), offlineDemo()]});
