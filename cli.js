require("dotenv").config();
const mongoose = require("mongoose");
const webpush = require("web-push");
const { connectDB, User, QRCode } = require("./db");

// encontra o dono do qrcode sorteado e envia a notificação push
const main = async () => {
  const code = (process.argv[2] || "").trim();
  const mensagem = process.argv.slice(3).join(" ").trim();

  // Mostra como usar o comando caso falte o código ou a mensagem
  if (!code || !mensagem) {
    console.log('Uso: node cli.js <CODIGO_QR> "<MENSAGEM>"');
    process.exit(1);
  }

  // Garante que as chaves VAPID estejam configuradas no .env antes de enviar o push
  if (!process.env.VAPID_PUBLIC || !process.env.VAPID_PRIVATE) {
    console.error("[cli] VAPID_PUBLIC e VAPID_PRIVATE devem estar definidas no .env");
    process.exit(1);
  }

  // confgiura as cahves (VAPID) na biblioteca web-push
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:promocao@gitcookies.com",
    process.env.VAPID_PUBLIC,
    process.env.VAPID_PRIVATE,
  );

  // Conecta no MongoDB
  await connectDB();

  try {
    // verifica se existe e já foi cadastrado por algum cliente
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

    // busca quem resgatou o qrcode e confere se tem assinatura push registrada
    const user = await User.findOne({ username: qr.owner });
    if (!user || !user.subscription || !user.subscription.endpoint) {
      console.error(`[cli] Cliente "${qr.owner}" não possui notificações push cadastradas.`);
      process.exitCode = 1;
      return;
    }

    // monta payload 
    const title = "Promoção GitCookies";
    const payload = JSON.stringify({
      title,
      message: mensagem,
      code,
    });

    // converte os dados do mongoose para js puro
    const subscription =
      typeof user.subscription.toObject === "function"
        ? user.subscription.toObject()
        : user.subscription;

    // envia a notificação push
    try {
      await webpush.sendNotification(subscription, payload);
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) {
        await User.updateOne(
          { _id: user._id },
          { $unset: { subscription: "" } },
        );
        console.error(
          `[cli] A assinatura push do cliente "${user.username}" expirou (${err.statusCode}) e foi removida. Peça para ele reativar as notificações no app.`,
        );
        process.exitCode = 1;
        return;
      }
      throw err;
    }

    // registra a notificação no histórico do cliente
    await User.updateOne(
      { _id: user._id },
      {
        $push: {
          notifications: {
            title,
            message: mensagem,
            code,
            sentAt: new Date(),
          },
        },
      },
    );

    console.log(`[cli] Notificação enviada para "${user.username}" (QR Code: ${code})`);
  } finally {
    await mongoose.disconnect();
  }
};

main().catch((err) => {
  console.error("[cli] Erro ao enviar notificação:", err.body || err.message || err);
  process.exit(1);
});
