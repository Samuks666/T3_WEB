# Promoção GitCookies — PWA

Aplicativo móvel PWA para cadastro de QR Codes promocionais com **MongoDB**, **html5-qrcode** e **Web Push Notifications (`web-push`)**.

## Configuração inicial

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Copie `.env.example` para `.env` e preencha:
   - `MONGODB_URI` (MongoDB local ou string de conexão do MongoDB Atlas)
   - `DB_NAME` (ex.: `gitcookies`)
   - `VAPID_PUBLIC` e `VAPID_PRIVATE` (gere com `npm run vapid`)

## Executando o projeto

- **Iniciar servidor backend + PWA:**
  ```bash
  npm start
  ```
- **Gerar novos QR Codes de teste (salvos em `qrcodes/` e no MongoDB):**
  ```bash
  node qrcodes.js 10
  ```
- **Enviar notificação push ao ganhador de um QR Code sorteado:**
  ```bash
  node manda_msg <CODIGO_QR> "Parabéns, você foi sorteado na promoção GitCookies! Entre em contato para receber seu prêmio."
  ```
  *(Também funciona com `node cli.js <CODIGO_QR> "<MENSAGEM>"`.)*

## Testando e apresentando no celular (HTTPS obrigatório)

No celular, **câmera (`html5-qrcode`)**, **Service Worker** e **Push Notifications** só funcionam em **HTTPS**. Com o servidor rodando em `http://localhost:3000`, exponha a porta usando um túnel HTTPS, por exemplo:

- **Cloudflare Tunnel (sem cadastro):**
  ```bash
  npx cloudflared tunnel --url http://localhost:3000
  ```
- **ngrok:**
  ```bash
  ngrok http 3000
  ```
- **Alternativa local:** defina `SSL_KEY` e `SSL_CERT` no `.env` para o `server.js` iniciar diretamente em `https://`.
