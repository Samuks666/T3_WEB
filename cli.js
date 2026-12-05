require("dotenv").config();
const mongoose = require("mongoose");
const webpush = require("web-push");
const { connectDB, User, QRCode } = require("./db");

const main = async () => {
  const code = (process.argv[2] || "").trim();
  const mensagem = process.argv.slice(3).join(" ").trim();

  if (!code || !mensagem) {
    console.log('Uso: node cli.js <CODIGO_QR> "<MENSAGEM>"');
    process.exit(1);
  }

  if (!process.env.VAPID_PUBLIC || !process.env.VAPID_PRIVATE) {
    console.error("[cli] VAPID_PUBLIC e VAPID_PRIVATE devem estar definidas no .env");
    process.exit(1);
  }

  webpush.setVapidDetails(
    "mailto:promocao@biscoitosx.com",
    process.env.VAPID_PUBLIC,
    process.env.VAPID_PRIVATE,
  );

  await connectDB();

  try {
    const qr = await QRCode.findOne({ code });
    if (!qr) {
      console.error(`[cli] QR Code "${code}" não encontrado.`);
      process.exitCode = 1;
      return;
    }

    if (!qr.owner) {
      console.error(`[cli] QR Code "${code}" ainda não foi cadastrado por nenhum cliente.`);
      process.exitCode = 1;
      return;
    }

    const user = await User.findOne({ username: qr.owner });
    if (!user || !user.subscription || !user.subscription.endpoint) {
      console.error(`[cli] Cliente "${qr.owner}" não possui notificações push cadastradas.`);
      process.exitCode = 1;
      return;
    }

    const payload = JSON.stringify({
      title: "Promoção Biscoitos X",
      message: mensagem,
      code,
    });

    await webpush.sendNotification(user.subscription, payload);
    console.log(`[cli] Notificação enviada para "${user.username}" (QR Code: ${code})`);
  } finally {
    await mongoose.disconnect();
  }
};

main().catch((err) => {
  console.error("[cli] Erro ao enviar notificação:", err.body || err.message || err);
  process.exit(1);
});
