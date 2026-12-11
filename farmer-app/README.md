# KrishiAI Farmer Application (`farmer-app`)

Independently deployable Farmer SaaS frontend connecting to the central KrishiAI REST API (`/api/v1`) and Socket.IO server.

## Run Locally
```bash
npx serve . -p 5171
```
Configure `API_BASE_URL` in `config/env.js` or via the in-app **Server URL** setting. Never store Gemini or database secrets in this frontend.
