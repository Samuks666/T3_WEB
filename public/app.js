const STORAGE_USER = "gitcookies_username";

let usuarioAtual = null;
let swRegistration = null;
let html5QrCode = null;
let cameraAberta = false;
let deferredPrompt = null;

function mostrarMsg(id, texto, tipo) {
  const el = document.getElementById(id);
  el.textContent = texto;
  el.className = texto ? `msg ${tipo}` : "msg oculto";
}

// ---------- Conta ----------

async function entrar(username) {
  mostrarMsg("msg-login", "", "");

  try {
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username }),
    });
    const dados = await res.json();

    if (!res.ok) {
      mostrarMsg("msg-login", dados.erro || "Erro ao entrar.", "erro");
      return;
    }

    usuarioAtual = dados.username;
    localStorage.setItem(STORAGE_USER, usuarioAtual);

    document.getElementById("nome-usuario").textContent = usuarioAtual;
    document.getElementById("tela-login").classList.add("oculto");
    document.getElementById("tela-app").classList.remove("oculto");
    mostrarMsg("msg-qr", "", "");

    await carregarQRCodes();

    if (swRegistration) {
      try {
        const status = await usaPush(usuarioAtual, swRegistration, true);
        document.getElementById("status-push").textContent = status.mensagem;
      } catch (err) {
        console.error("Erro ao verificar push:", err);
      }
    }
  } catch {
    mostrarMsg("msg-login", "Erro de conexão com o servidor.", "erro");
  }
}

async function sair() {
  await fecharCamera();
  usuarioAtual = null;
  localStorage.removeItem(STORAGE_USER);

  document.getElementById("tela-app").classList.add("oculto");
  document.getElementById("tela-login").classList.remove("oculto");
  document.getElementById("input-username").value = "";
}

// ---------- Notificações Push ----------

async function ativarNotificacoes() {
  const statusEl = document.getElementById("status-push");

  try {
    if (!swRegistration) {
      swRegistration = await navigator.serviceWorker.ready;
    }
    const resultado = await usaPush(usuarioAtual, swRegistration, false);
    statusEl.textContent = resultado.mensagem;
  } catch (err) {
    statusEl.textContent = `Erro ao ativar notificações: ${err.message}`;
  }
}

// ---------- Leitura e Cadastro de QR Codes ----------

async function abrirCamera() {
  if (cameraAberta) {
    await fecharCamera();
    return;
  }

  if (typeof Html5Qrcode === "undefined") {
    mostrarMsg("msg-qr", "Biblioteca html5-qrcode não carregada.", "erro");
    return;
  }

  mostrarMsg("msg-qr", "", "");
  html5QrCode = new Html5Qrcode("leitor");
  const config = { fps: 10, qrbox: 220 };

  const onScanSuccess = async (decodedText) => {
    await fecharCamera();
    await enviarQRCode(decodedText);
  };

  try {
    await html5QrCode.start(
      { facingMode: "environment" },
      config,
      onScanSuccess,
    );
    cameraAberta = true;
    document.getElementById("btn-camera").textContent = "Fechar câmera";
  } catch {
    try {
      const cameras = await Html5Qrcode.getCameras();
      if (!cameras.length) {
        mostrarMsg("msg-qr", "Nenhuma câmera encontrada.", "erro");
        return;
      }
      await html5QrCode.start(cameras[0].id, config, onScanSuccess);
      cameraAberta = true;
      document.getElementById("btn-camera").textContent = "Fechar câmera";
    } catch (err) {
      mostrarMsg(
        "msg-qr",
        `Erro ao abrir câmera: ${err.message || err}`,
        "erro",
      );
    }
  }
}

async function fecharCamera() {
  if (html5QrCode && cameraAberta) {
    try {
      await html5QrCode.stop();
      html5QrCode.clear();
    } catch (err) {
      console.error("Erro ao fechar câmera:", err);
    }
  }
  cameraAberta = false;
  document.getElementById("btn-camera").textContent =
    "Ler QR Code com a câmera";
}

async function enviarQRCode(code) {
  const codigoLimpo = (code || "").trim();
  if (!usuarioAtual || !codigoLimpo) return;

  try {
    const res = await fetch("/api/qrcodes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: usuarioAtual, code: codigoLimpo }),
    });
    const dados = await res.json();

    if (!res.ok) {
      mostrarMsg("msg-qr", dados.erro || "Erro ao cadastrar QR Code.", "erro");
      return;
    }

    mostrarMsg("msg-qr", `${dados.mensagem} (${dados.qrcode.code})`, "ok");
    await carregarQRCodes();
  } catch {
    mostrarMsg("msg-qr", "Falha de conexão com o servidor.", "erro");
  }
}

async function carregarQRCodes() {
  if (!usuarioAtual) return;

  try {
    const res = await fetch(`/api/qrcodes/${encodeURIComponent(usuarioAtual)}`);
    const codigos = await res.json();

    document.getElementById("total-qrcodes").textContent = codigos.length;
    const lista = document.getElementById("lista-qrcodes");
    lista.innerHTML = "";

    if (codigos.length === 0) {
      const li = document.createElement("li");
      li.textContent = "Nenhum QR Code cadastrado ainda.";
      lista.appendChild(li);
      return;
    }

    codigos.forEach((item) => {
      const li = document.createElement("li");
      const data = item.claimedAt
        ? new Date(item.claimedAt).toLocaleString("pt-BR")
        : "";
      li.textContent = data ? `${item.code} — ${data}` : item.code;
      lista.appendChild(li);
    });
  } catch (err) {
    console.error("Erro ao carregar QR Codes:", err);
  }
}

// ---------- Instalação do PWA ----------

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredPrompt = event;
  document.getElementById("btn-instalar").classList.remove("oculto");
});

async function instalarApp() {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  document.getElementById("btn-instalar").classList.add("oculto");
}

// ---------- Inicialização ----------

document.addEventListener("DOMContentLoaded", async () => {
  if ("serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.register("./service-worker.js");
      swRegistration = await navigator.serviceWorker.ready;
    } catch (err) {
      console.error("Erro ao registrar Service Worker:", err);
    }
  }

  document.getElementById("form-login").addEventListener("submit", (e) => {
    e.preventDefault();
    entrar(document.getElementById("input-username").value.trim());
  });

  document
    .getElementById("form-manual")
    .addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = document.getElementById("input-codigo");
      await enviarQRCode(input.value.trim());
      input.value = "";
    });

  const salvo = localStorage.getItem(STORAGE_USER);
  if (salvo) {
    entrar(salvo);
  }
});
