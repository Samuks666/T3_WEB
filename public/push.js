function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

// função para obter chave pública
async function obterChavePublica() {
  const resposta = await fetch("/api/vapid-public-key");
  const dados = await resposta.json();
  if (!resposta.ok) {
    throw new Error(dados.erro || "Erro ao obter chave pública VAPID.");
  }
  return dados.publicKey;
}

//Salvar os dados do usuário (nome e dispositivo) para notificações
async function cadastraPushServidor(username, subscription) {
  const resposta = await fetch("/api/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, subscription }),
  });

  const dados = await resposta.json();
  if (!resposta.ok) {
    throw new Error(dados.erro || "Erro ao salvar assinatura no servidor.");
  }
}

// Ativar uso de notificações
async function usaPush(username, registration, silencioso = false) {
  if (
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  ) {
    return {
      ok: false,
      mensagem: "Este navegador não suporta notificações push.",
    };
  }

  let permissao = Notification.permission;
  if (permissao !== "granted") {
    if (silencioso) {
      return {
        ok: false,
        mensagem: "Ative as notificações para receber o aviso do sorteio.",
      };
    }
    permissao = await Notification.requestPermission();
  }

  if (permissao !== "granted") {
    return { ok: false, mensagem: "Permissão de notificações negada." };
  }

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    const publicKey = await obterChavePublica();
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  await cadastraPushServidor(username, subscription);
  return { ok: true, mensagem: "Notificações ativadas para este dispositivo!" };
}
