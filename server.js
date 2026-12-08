require("dotenv").config();
const fs = require("node:fs");
const https = require("node:https");
const path = require("node:path");
const express = require("express");
const { connectDB, User, QRCode } = require("./db");

const app = express();
const port = Number(process.env.PORT || 3000);

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Serve localmente a biblioteca html5-qrcode
app.get("/vendor/html5-qrcode.min.js", (req, res) => {
  res.sendFile(
    path.join(__dirname, "node_modules", "html5-qrcode", "html5-qrcode.min.js"),
  );
});

// Envia a chave pública VAPID do servidor para o navegador criar a assinatura push
app.get("/api/vapid-public-key", (req, res) => {
  if (!process.env.VAPID_PUBLIC) {
    return res
      .status(500)
      .json({ erro: "VAPID_PUBLIC não configurada no servidor." });
  }
  res.json({ publicKey: process.env.VAPID_PUBLIC });
});

// Identifica o usuário pelo nome, se não existir cria 
app.post("/api/login", async (req, res) => {
  try {
    const username = (req.body.username || "").trim();
    if (!username) {
      return res.status(400).json({ erro: "Informe um nome de usuário." });
    }

    const user = await User.findOneAndUpdate(
      { username },
      { $setOnInsert: { username } },
      { upsert: true, returnDocument: "after" },
    );

    res.json({
      username: user.username,
      temNotificacao: Boolean(user.subscription && user.subscription.endpoint),
    });
  } catch (err) {
    console.error("[servidor] erro no login:", err);
    res.status(500).json({ erro: "Erro ao identificar cliente." });
  }
});

// Recebe e salva o objeto subscription do dispositivo do cliente para envio de push
app.post("/api/subscribe", async (req, res) => {
  try {
    const username = (req.body.username || "").trim();
    const { subscription } = req.body;

    if (!username || !subscription || !subscription.endpoint) {
      return res
        .status(400)
        .json({ erro: "Usuário e assinatura push são obrigatórios." });
    }

    await User.findOneAndUpdate(
      { username },
      { subscription },
      { upsert: true, returnDocument: "after" },
    );

    res.json({ mensagem: "Notificações push registradas com sucesso!" });
  } catch (err) {
    console.error("[servidor] erro ao salvar subscription:", err);
    res.status(500).json({ erro: "Erro ao registrar notificações." });
  }
});

// Retorna todos os QR Codes cadastrados do usuário
app.get("/api/qrcodes/:username", async (req, res) => {
  try {
    const username = req.params.username.trim();
    const codigos = await QRCode.find({ owner: username }).sort({
      claimedAt: -1,
    });
    res.json(codigos);
  } catch (err) {
    console.error("[servidor] erro ao listar qrcodes:", err);
    res.status(500).json({ erro: "Erro ao buscar QR Codes." });
  }
});

// Retorna o histórico de notificações já enviadas ao usuário 
app.get("/api/notifications/:username", async (req, res) => {
  try {
    const username = req.params.username.trim();
    const user = await User.findOne({ username }).select("notifications");
    const notificacoes = user?.notifications
      ? [...user.notifications].sort(
        (a, b) => new Date(b.sentAt) - new Date(a.sentAt),
      )
      : [];
    res.json(notificacoes);
  } catch (err) {
    console.error("[servidor] erro ao listar notificações:", err);
    res.status(500).json({ erro: "Erro ao buscar notificações." });
  }
});

// Associa um QR Code lido ou digitado ao usuário 
app.post("/api/qrcodes", async (req, res) => {
  try {
    const username = (req.body.username || "").trim();
    const code = (req.body.code || "").trim();

    if (!username || !code) {
      return res
        .status(400)
        .json({ erro: "Usuário e código QR são obrigatórios." });
    }

    const user = await User.findOne({ username });
    if (!user) {
      return res
        .status(404)
        .json({ erro: "Cliente não encontrado. Faça login novamente." });
    }

    let qr = await QRCode.findOne({ code });

    if (qr && qr.owner === username) {
      return res.status(409).json({ erro: "Você já cadastrou este QR Code." });
    }

    if (qr && qr.owner) {
      return res
        .status(409)
        .json({ erro: "Este QR Code já foi cadastrado por outro cliente." });
    }

    if (qr) {
      qr.owner = username;
      qr.claimedAt = new Date();
      await qr.save();
    } else {
      qr = await QRCode.create({
        code,
        owner: username,
        claimedAt: new Date(),
      });
    }

    res.status(201).json({
      mensagem: "QR Code cadastrado com sucesso!",
      qrcode: qr,
    });
  } catch (err) {
    console.error("[servidor] erro ao cadastrar qrcode:", err);
    res.status(500).json({ erro: "Erro ao cadastrar QR Code." });
  }
});

// conexão com o banco e inicia servidor na porta 3000
const start = async () => {
  await connectDB();

  const sslKey = process.env.SSL_KEY;
  const sslCert = process.env.SSL_CERT;

  if (sslKey && sslCert) {
    const options = {
      key: fs.readFileSync(sslKey),
      cert: fs.readFileSync(sslCert),
    };
    https.createServer(options, app).listen(port, () => {
      console.log(`[servidor] https://localhost:${port}`);
    });
  } else {
    app.listen(port, () => {
      console.log(`[servidor] http://localhost:${port}`);
    });
  }
};

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
