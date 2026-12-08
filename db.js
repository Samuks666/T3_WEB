require("dotenv").config();
const mongoose = require("mongoose");

// usuarios guarda nome, subscription e notificações 
const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true },
    // navegador devolve esse objeto no pushManager.subscribe()
    subscription: {
      endpoint: String,
      expirationTime: Number,
      keys: {
        p256dh: String,
        auth: String,
      },
    },
    notifications: [
      {
        title: String,
        message: String,
        code: String,
        sentAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true },
);

// qrcodes guarda o código, o dono e a data do resgate
const qrCodeSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    owner: { type: String, default: null },     // username de quem cadastrou; null = livre
    claimedAt: { type: Date, default: null },   // data de resgate
  },
  { timestamps: true },
);

const User = mongoose.model("User", userSchema);
const QRCode = mongoose.model("QRCode", qrCodeSchema);

const connectDB = async () => {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI não definida no .env");

  await mongoose.connect(uri, { dbName: process.env.DB_NAME });
  console.log("[banco] MongoDB conectado");
};

module.exports = { connectDB, User, QRCode };
