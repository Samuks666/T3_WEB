const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const mongoose = require("mongoose");
const QRImage = require("qrcode");
const { connectDB, QRCode } = require("./db");

const PASTA = path.join(__dirname, "qrcodes");

const gerarCodigo = () => crypto.randomBytes(4).toString("hex").toUpperCase();

const main = async () => {
  const quantidade = parseInt(process.argv[2], 10) || 10;

  fs.mkdirSync(PASTA, { recursive: true });
  await connectDB();

  let criados = 0;
  while (criados < quantidade) {
    const code = gerarCodigo();

    try {
      await QRCode.create({ code });
    } catch (err) {
      if (err.code === 11000) continue; // Qrcode repetido
      throw err;
    }

    await QRImage.toFile(path.join(PASTA, `${code}.png`), code, { width: 400 });
    console.log(`[qrcode] ${code}`);
    criados++;
  }

  console.log(`${criados} códigos gerados em ${PASTA}`);
  await mongoose.disconnect();
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
