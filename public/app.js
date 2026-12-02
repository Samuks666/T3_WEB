const STORAGE_USER = "biscoitos_username";

// Elementos da tela
const telaLogin = document.getElementById("tela-login");
const telaApp = document.getElementById("tela-app");
const formLogin = document.getElementById("form-login");
const inputUsername = document.getElementById("input-username");
const msgLogin = document.getElementById("msg-login");
const nomeUsuarioEl = document.getElementById("nome-usuario");
const btnSair = document.getElementById("btn-sair");

const statusPushEl = document.getElementById("status-push");
const btnPush = document.getElementById("btn-push");

const btnCamera = document.getElementById("btn-camera");
const msgQr = document.getElementById("msg-qr");
const formManual = document.getElementById("form-manual");
const inputCodigo = document.getElementById("input-codigo");
const listaQrcodesEl = document.getElementById("lista-qrcodes");
const totalQrcodesEl = document.getElementById("total-qrcodes");

let usuarioAtual = null;
let scanner = null;
let cameraAberta = false;
let enviandoCodigo = false;

// ---------- Helpers ----------

const mostrarMensagem = (el, texto, tipo = "info") => {
  el.textContent = texto;
  el.className = `mensagem ${tipo}`;
};

const limparMensagem = (el) => {
  el.textContent = "";
  el.className = "mensagem oculto";
};

// Converte a chave pública VAPID (base64url) para Uint8Array
const urlBase64ToUint8Array = (base64String) => {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
};

// ---------- Service Worker & Push ----------

const registrarServiceWorker = async () => {
  if (!("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register("/worker.js");
  } catch (err) {
    console.error("Erro ao registrar Service Worker:", err);
    return null;
  }
};

const atualizarStatusPush = (texto, ativado = false) => {
  statusPushEl.textContent = texto;
  btnPush.textContent = ativado ? "Atualizar assinatura push" : "Ativar notificações";
};

const ativarNotificacoes = async (silencioso = false) => {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    atualizarStatusPush("Seu navegador não suporta notificações push.");
    btnPush.disabled = true;
    return;
  }

  try {
    let permissao = Notification.permission;
    if (permissao !== "granted") {
      if (silencioso) return;
      permissao = await Notification.requestPermission();
    }

    if (permissao !== "granted") {
      atualizarStatusPush("Permissão de notificações negada no navegador.");
      return;
    }

    const resKey = await fetch("/api/vapid-public-key");
    const { publicKey, erro } = await resKey.json();
    if (!resKey.ok) throw new Error(erro || "Erro ao obter chave VAPID.");

    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const resSub = await fetch("/api/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: usuarioAtual, subscription }),
    });

    const dados = await resSub.json();
    if (!resSub.ok) throw new Error(dados.erro || "Erro ao registrar notificações.");

    atualizarStatusPush("Notificações ativadas para este dispositivo!", true);
  } catch (err) {
    console.error("Erro nas notificações push:", err);
    if (!silencioso) {
      atualizarStatusPush(`Não foi possível ativar: ${err.message}`);
    }
  }
};

// ---------- QR Codes ----------

const carregarQRCodes = async () => {
  if (!usuarioAtual) return;

  try {
    const res = await fetch(`/api/qrcodes/${encodeURIComponent(usuarioAtual)}`);
    const codigos = await res.json();

    totalQrcodesEl.textContent = codigos.length;
    listaQrcodesEl.innerHTML = "";

    if (codigos.length === 0) {
      const li = document.createElement("li");
      li.textContent = "Nenhum QR Code cadastrado ainda.";
      listaQrcodesEl.appendChild(li);
      return;
    }

    codigos.forEach((item) => {
      const li = document.createElement("li");

      const spanCodigo = document.createElement("span");
      spanCodigo.className = "codigo";
      spanCodigo.textContent = item.code;

      const spanData = document.createElement("span");
      spanData.className = "data";
      spanData.textContent = item.claimedAt
        ? new Date(item.claimedAt).toLocaleString("pt-BR")
        : "";

      li.appendChild(spanCodigo);
      li.appendChild(spanData);
      listaQrcodesEl.appendChild(li);
    });
  } catch (err) {
    console.error("Erro ao carregar QR Codes:", err);
  }
};

const enviarQRCode = async (code) => {
  if (!usuarioAtual || !code || enviandoCodigo) return;
  enviandoCodigo = true;

  try {
    const res = await fetch("/api/qrcodes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: usuarioAtual, code: code.trim() }),
    });

    const dados = await res.json();
    if (!res.ok) {
      mostrarMensagem(msgQr, dados.erro || "Erro ao cadastrar QR Code.", "erro");
      return;
    }

    mostrarMensagem(msgQr, `${dados.mensagem} (${dados.qrcode.code})`, "ok");
    await carregarQRCodes();
  } catch (err) {
    mostrarMensagem(msgQr, "Falha de conexão com o servidor.", "erro");
  } finally {
    enviandoCodigo = false;
  }
};

// ---------- Leitor de Câmera (html5-qrcode) ----------

const fecharCamera = async () => {
  if (scanner && cameraAberta) {
    try {
      await scanner.stop();
      scanner.clear();
    } catch (err) {
      console.error("Erro ao parar câmera:", err);
    }
  }
  cameraAberta = false;
  btnCamera.textContent = "Abrir câmera para ler QR Code";
};

const abrirCamera = async () => {
  if (typeof Html5Qrcode === "undefined") {
    mostrarMensagem(msgQr, "Biblioteca html5-qrcode não carregada.", "erro");
    return;
  }

  limparMensagem(msgQr);
  scanner = new Html5Qrcode("leitor");

  const config = { fps: 10, qrbox: { width: 240, height: 240 } };

  const aoLer = async (textoDecodificado) => {
    await fecharCamera();
    await enviarQRCode(textoDecodificado);
  };

  try {
    // Tenta abrir a câmera traseira (padrão no celular)
    await scanner.start({ facingMode: "environment" }, config, aoLer);
    cameraAberta = true;
    btnCamera.textContent = "Fechar câmera";
  } catch {
    // Fallback para primeira câmera disponível (ex: webcam de notebook)
    try {
      const cameras = await Html5Qrcode.getCameras();
      if (!cameras.length) {
        mostrarMensagem(msgQr, "Nenhuma câmera encontrada neste dispositivo.", "erro");
        return;
      }
      await scanner.start(cameras[0].id, config, aoLer);
      cameraAberta = true;
      btnCamera.textContent = "Fechar câmera";
    } catch (err) {
      mostrarMensagem(msgQr, `Erro ao abrir a câmera: ${err.message || err}`, "erro");
    }
  }
};

// ---------- Autenticação ----------

const entrar = async (username) => {
  limparMensagem(msgLogin);

  try {
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username }),
    });

    const dados = await res.json();
    if (!res.ok) {
      mostrarMensagem(msgLogin, dados.erro || "Erro ao entrar.", "erro");
      return;
    }

    usuarioAtual = dados.username;
    localStorage.setItem(STORAGE_USER, usuarioAtual);
    nomeUsuarioEl.textContent = usuarioAtual;

    telaLogin.classList.add("oculto");
    telaApp.classList.remove("oculto");
    limparMensagem(msgQr);

    await carregarQRCodes();

    if ("Notification" in window && Notification.permission === "granted") {
      await ativarNotificacoes(true);
    } else {
      atualizarStatusPush("Ative as notificações para ser avisado caso seja sorteado.", false);
    }
  } catch {
    mostrarMensagem(msgLogin, "Não foi possível conectar ao servidor.", "erro");
  }
};

const sair = async () => {
  await fecharCamera();
  usuarioAtual = null;
  localStorage.removeItem(STORAGE_USER);
  telaApp.classList.add("oculto");
  telaLogin.classList.remove("oculto");
  inputUsername.value = "";
};

// ---------- Eventos ----------

formLogin.addEventListener("submit", (e) => {
  e.preventDefault();
  entrar(inputUsername.value.trim());
});

btnSair.addEventListener("click", sair);

btnPush.addEventListener("click", () => ativarNotificacoes(false));

btnCamera.addEventListener("click", () => {
  if (cameraAberta) {
    fecharCamera();
  } else {
    abrirCamera();
  }
});

formManual.addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = inputCodigo.value.trim();
  if (!code) return;
  await enviarQRCode(code);
  inputCodigo.value = "";
});

// Inicialização
registrarServiceWorker();
const salvo = localStorage.getItem(STORAGE_USER);
if (salvo) {
  entrar(salvo);
}
