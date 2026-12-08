const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const mongoose = require("mongoose");
const QRImage = require("qrcode");
const { connectDB, QRCode } = require("./db");

const PASTA = path.join(__dirname, "qrcodes");

// Gera um código promocional aleatório de 8 caracteres hexadecimais
const gerarCodigo = () => crypto.randomBytes(4).toString("hex").toUpperCase();

const main = async () => {
  const quantidade = parseInt(process.argv[2], 10) || 10; // mantém valor padrão 

  fs.mkdirSync(PASTA, { recursive: true });
  await connectDB();

  let criados = 0;
  while (criados < quantidade) {
    const code = gerarCodigo();

    try {
      await QRCode.create({ code }); // insere qrcode no banco de dados
    } catch (err) {
      if (err.code === 11000) continue; // Qrcode repetido
      throw err;
    }

    await QRImage.toFile(path.join(PASTA, `${code}.png`), code, { width: 400 }); //cria imagem com qrcode 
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
