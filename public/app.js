const STORAGE_USER = "gitcookies_username";

let usuarioAtual = null;
let swRegistration = null;
let html5QrCode = null;
let cameraAberta = false;
let processandoLeitura = false;
let deferredPrompt = null;

// mostrar ou ocultar as msg (div msg-login e msg-qr)
function mostrarMsg(id, texto, tipo) {
  const el = document.getElementById(id);
  el.textContent = texto;
  el.className = texto ? `msg ${tipo}` : "msg oculto";
}

// Faz login (ou cria a conta) e salva o usuário no localStorage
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

    await carregarQRCodes(); // mostra os qrcodes do usuário 
    await carregarNotificacoes(); // mostra as notificações do usuário

    if (swRegistration) { // se o worker está instalado synca as notificações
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

// encerra a sessão
async function sair() {
  await fecharCamera(); // fecha camera 
  usuarioAtual = null;
  localStorage.removeItem(STORAGE_USER); // remove usuário local 

  // volta para a tela de login 
  document.getElementById("tela-app").classList.add("oculto");
  document.getElementById("tela-login").classList.remove("oculto");
  document.getElementById("input-username").value = "";
  document.getElementById("bloco-notificacoes").classList.add("oculto");
  document.getElementById("lista-notificacoes").innerHTML = "";
  document.getElementById("status-push").textContent =
    "Ative as notificações para receber o aviso do sorteio.";
}

// garante que o Service Worker está on e ativa as notificações push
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

// muda botão da camera "Ler QR Code" e "Fechar câmera"
function atualizarBotaoCamera(aberta) {
  const btn = document.getElementById("btn-camera");
  const label = document.getElementById("btn-camera-label");
  const texto = aberta ? "Fechar câmera" : "Ler QR Code com a câmera";
  if (label) {
    label.textContent = texto;
  } else if (btn) {
    btn.textContent = texto;
  }
  if (btn) {
    btn.classList.toggle("btn-camera-ativa", aberta);
  }
}

// Abre a câmera usando html5-qrcode e lê o código, chama enviarQRCode automaticamente
async function abrirCamera() {
  if (cameraAberta) {
    await fecharCamera();
    return;
  }

  if (!window.isSecureContext) {
    mostrarMsg(
      "msg-qr",
      "A câmera exige HTTPS (ou localhost). Abra o app por um link HTTPS.",
      "erro",
    );
    return;
  }

  if (typeof Html5Qrcode === "undefined") {
    mostrarMsg("msg-qr", "Biblioteca html5-qrcode não carregada.", "erro");
    return;
  }

  mostrarMsg("msg-qr", "", "");
  processandoLeitura = false;
  html5QrCode = new Html5Qrcode("leitor");
  const config = { fps: 10, qrbox: 220 };

  const onScanSuccess = async (decodedText) => {
    if (processandoLeitura) return;
    processandoLeitura = true;
    try {
      await fecharCamera();
      await enviarQRCode(decodedText);
    } finally {
      processandoLeitura = false;
    }
  };

  try {
    await html5QrCode.start(
      { facingMode: "environment" },
      config,
      onScanSuccess,
    );
    cameraAberta = true;
    atualizarBotaoCamera(true);
  } catch {
    try {
      const cameras = await Html5Qrcode.getCameras();
      if (!cameras.length) {
        html5QrCode = null;
        mostrarMsg("msg-qr", "Nenhuma câmera encontrada.", "erro");
        return;
      }
      await html5QrCode.start(cameras[0].id, config, onScanSuccess);
      cameraAberta = true;
      atualizarBotaoCamera(true);
    } catch (err) {
      html5QrCode = null;
      mostrarMsg(
        "msg-qr",
        `Erro ao abrir câmera: ${err.message || err}`,
        "erro",
      );
    }
  }
}

// funçaõ de fechar camera 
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
  atualizarBotaoCamera(false);
}

// Envia o QR Code lido ou digitado para POST /api/qrcodes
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

// Consulta GET /api/qrcodes/:username para mostrar os qrcodes 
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
      li.className = "empty-state";
      li.innerHTML = `
        <svg class="icon icon--lg" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="3" width="7" height="7" />
          <rect x="14" y="3" width="7" height="7" />
          <rect x="3" y="14" width="7" height="7" />
          <line x1="14" y1="14" x2="21" y2="21" />
        </svg>
        <p>Nenhum QR Code cadastrado ainda. Leia o código de uma embalagem para começar.</p>
      `;
      lista.appendChild(li);
      return;
    }

    codigos.forEach((item, index) => {
      const li = document.createElement("li");
      li.className = "qr-item";
      li.style.animationDelay = `${Math.min(index, 8) * 120}ms`;

      const codeSpan = document.createElement("span");
      codeSpan.className = "qr-code-value";
      codeSpan.textContent = item.code;
      li.appendChild(codeSpan);

      if (item.claimedAt) {
        const dateSpan = document.createElement("span");
        dateSpan.className = "qr-code-date";
        dateSpan.textContent = new Date(item.claimedAt).toLocaleString("pt-BR");
        li.appendChild(dateSpan);
      }

      lista.appendChild(li);
    });
  } catch (err) {
    console.error("Erro ao carregar QR Codes:", err);
  }
}

// Consulta GET /api/notifications/:username e exibe o histórico
async function carregarNotificacoes() {
  if (!usuarioAtual) return;

  try {
    const res = await fetch(
      `/api/notifications/${encodeURIComponent(usuarioAtual)}`,
    );
    if (!res.ok) return;
    const notificacoes = await res.json();

    const bloco = document.getElementById("bloco-notificacoes");
    const lista = document.getElementById("lista-notificacoes");
    document.getElementById("total-notificacoes").textContent =
      notificacoes.length;
    lista.innerHTML = "";

    if (!notificacoes.length) {
      bloco.classList.add("oculto");
      return;
    }

    bloco.classList.remove("oculto");
    notificacoes.forEach((item, index) => {
      const li = document.createElement("li");
      li.style.animationDelay = `${Math.min(index, 8) * 120}ms`;
      const msgEl = document.createElement("div");
      msgEl.textContent = item.message;
      li.appendChild(msgEl);

      const meta = document.createElement("small");
      const data = item.sentAt
        ? new Date(item.sentAt).toLocaleString("pt-BR")
        : "";
      meta.textContent = [item.code ? `QR Code: ${item.code}` : "", data]
        .filter(Boolean)
        .join(" — ");
      li.appendChild(meta);

      lista.appendChild(li);
    });
  } catch (err) {
    console.error("Erro ao carregar notificações:", err);
  }
}

// evento de PWA pode ser instalado e libera o botão "Instalar aplicativo"
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredPrompt = event;
  document.getElementById("btn-instalar").classList.remove("oculto");
});

// Abre o prompt nativo de instalação do PWA quando o usuário clica no botão "Instalar aplicativo"
async function instalarApp() {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  document.getElementById("btn-instalar").classList.add("oculto");
}

// registra o Service Worker, conecta os formulários e restaura o login salvo no localStorage
document.addEventListener("DOMContentLoaded", async () => {
  if ("serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.register("./service-worker.js");
      swRegistration = await navigator.serviceWorker.ready;
      navigator.serviceWorker.addEventListener("message", (event) => {
        if (event.data && event.data.type === "PUSH_RECEIVED") {
          carregarNotificacoes();
        }
      });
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
