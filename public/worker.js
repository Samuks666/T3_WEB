const CACHE_NAME = "biscoitos-x-v1";
const ARQUIVOS_CACHE = [
  "/",
  "/index.html",
  "/app.js",
  "/manifest.json",
  "/icon-192.png",
  "/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ARQUIVOS_CACHE)),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((chaves) =>
      Promise.all(
        chaves
          .filter((chave) => chave !== CACHE_NAME)
          .map((chave) => caches.delete(chave)),
      ),
    ),
  );
  self.clients.claim();
});

// Network-first para arquivos estáticos (não interfere em /api/*)
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/")
  ) {
    return;
  }

  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request)),
  );
});

// Recebimento de notificações push enviadas pelo backend
self.addEventListener("push", (event) => {
  let dados = {
    title: "Promoção Biscoitos X",
    body: "Você recebeu uma nova mensagem!",
  };

  if (event.data) {
    try {
      dados = event.data.json();
    } catch {
      dados.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(dados.title || "Promoção Biscoitos X", {
      body: dados.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { code: dados.code || null },
    }),
  );
});

// Ao clicar na notificação, foca ou abre o aplicativo
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((abas) => {
      if (abas.length > 0) return abas[0].focus();
      return clients.openWindow("/");
    }),
  );
});
