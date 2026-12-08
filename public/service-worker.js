// Nome do cache atual e lista de arquivos estáticos do PWA salvos para acesso offline
const CACHE_NAME = "gitcookies-v2";
const STATIC_ASSETS = [
  "/",
  "/index.html",
  "/styles.css",
  "/app.js",
  "/push.js",
  "/manifest.json",
  "/icon-192.png",
  "/icon-512.png",
  "/vendor/html5-qrcode.min.js",
];

// Dispara na instalação do Service Worker (cache dos arquivos)
self.addEventListener("install", (event) => {
  console.log("Service Worker: install");
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

// Dispara após a ativação
self.addEventListener("activate", (event) => {
  console.log("Service Worker: activate");
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => clients.claim()),
  );
});

// Network-first e se tiver offline tenta resolver localmente (necessário para instalar)
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(request, clone))
            .catch(() => { });
        }
        return response;
      })
      .catch(() =>
        caches
          .match(request)
          .then((cached) => cached || caches.match("/index.html")),
      ),
  );
});

// Dispara quando recebe notificação e exibe a notificação
self.addEventListener("push", (event) => {
  let data = {};

  if (event.data) {
    try {
      data = event.data.json();
    } catch {
      data = { message: event.data.text() };
    }
  }

  // garantir um conteudo na mensagem
  const title = data.title || "Promoção GitCookies";
  const message =
    data.message || data.body || "Você recebeu uma nova mensagem!";

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, {
        body: message,
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        data,
      }),
      clients
        .matchAll({ type: "window", includeUncontrolled: true })
        .then((abas) => {
          abas.forEach((aba) =>
            aba.postMessage({ type: "PUSH_RECEIVED", data }),
          );
        }),
    ]),
  );
});

// Dispara quando o usuário clica na notificação
self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((abas) => {
        if (abas.length > 0) {
          abas[0].postMessage({
            type: "PUSH_RECEIVED",
            data: event.notification.data,
          });
          return abas[0].focus();
        }
        return clients.openWindow("/");
      }),
  );
});
