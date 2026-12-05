self.addEventListener("install", () => {
  console.log("Service Worker: install");
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  console.log("Service Worker: activate");
  event.waitUntil(clients.claim());
});

// Para exibir a notificação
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
  const title = data.title || "Promoção Biscoitos X";
  const message =
    data.message || data.body || "Você recebeu uma nova mensagem!";

  event.waitUntil(
    self.registration.showNotification(title, {
      body: message,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data,
    }),
  );
});

// Quando o usuário clicar na notificação
self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((abas) => {
        if (abas.length > 0) return abas[0].focus();
        return clients.openWindow("/");
      }),
  );
});
