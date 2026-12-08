// Converte a chave pública VAPID de txt para bin 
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

// Busca a chave pública VAPID do servidor
async function obterChavePublica() {
  const resposta = await fetch("/api/vapid-public-key");
  const dados = await resposta.json();
  if (!resposta.ok) {
    throw new Error(dados.erro || "Erro ao obter chave pública VAPID.");
  }
  return dados.publicKey;
}

// salva subscription do dispositivo no banco de dados 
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

// comparar chaves VAPID 
function chavesIguais(chaveA, chaveB) {
  if (!chaveA || !chaveB) return false;
  const a = new Uint8Array(chaveA);
  const b = new Uint8Array(chaveB);
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

// ativação das notificações web push 
async function usaPush(username, registration, silencioso = false) {
  if (!window.isSecureContext) {
    return {
      ok: false,
      mensagem:
        "Notificações push exigem HTTPS (ou localhost). Abra o app por um link HTTPS.",
    };
  }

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

  const publicKey = await obterChavePublica();
  const applicationServerKey = urlBase64ToUint8Array(publicKey);

  let subscription = await registration.pushManager.getSubscription();

  // Se a chave VAPID do servidor mudou, remove a assinatura antiga e cria uma nova
  if (
    subscription &&
    subscription.options &&
    subscription.options.applicationServerKey &&
    !chavesIguais(
      subscription.options.applicationServerKey,
      applicationServerKey,
    )
  ) {
    await subscription.unsubscribe();
    subscription = null;
  }

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey,
    });
  }

  const payloadSubscription =
    typeof subscription.toJSON === "function"
      ? subscription.toJSON()
      : subscription;

  await cadastraPushServidor(username, payloadSubscription);
  return { ok: true, mensagem: "Notificações ativadas para este dispositivo!" };
}
