# KrishiAI — Setup & Firebase Deployment Guide

## Running Locally
Because KrishiAI uses standard ES Modules (`type="module"`), serve the project over a local HTTP server (for example):

```bash
python -m http.server 8080
# or
npx serve .
```

Then open `http://localhost:8080`.

## Connecting Your Existing Firebase Project, Gemini AI & Agmarknet API
Click **API & Firebase Setup** in the header or sidebar and enter:
1. **Firebase Web Config** (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`) — or edit `js/config.js` directly.
2. **Gemini API Key** — enables Gemini Vision leaf screening, bilingual Kannada/English AI assistant, and chat translation.
3. **data.gov.in API Key** — enables live Karnataka Agmarknet APMC prices (`resourceId: 9ef84268-d588-465a-a308-a864a43d0070`).

Without external keys, KrishiAI runs in **Local Persistence Mode** (`localStorage` + `BroadcastChannel` cross-tab real-time sync) with honest fallback indicators and zero fabricated live prices.

## Firestore Collections
- `users`, `listings`, `orders`, `chats`, `messages`, `scans`, `reports`, `feedback`, `schemes`, `farmLogs`, `wishlist`
- Security rules are provided in `firebase/firestore.rules` and `firebase/storage.rules`.
