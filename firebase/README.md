# KrishiAI — Firebase Hosting & Cloud Functions Server Setup

KrishiAI is connected directly to the dedicated Firebase Web project **`krishiai-web-2026`** (legacy Android project `krishiai-f3320` remains untouched). The manual UI configuration button has been removed; frontend configuration is pre-wired in `js/config.js`.

## Firebase Project Resources
- **Project ID:** `krishiai-web-2026`
- **Hosting URL:** `https://krishiai-web-2026.web.app`
- **Cloud Function Server (`firebase/functions`):** Exports HTTP v2 API `api` (region `asia-south1`), automatically routed via `/api/v1/**` in `firebase.json`:
  - `GET /api/v1/health`
  - `GET /api/v1/weather` (Live Open-Meteo 7d past, 24h spray advisory, 7d forecast)
  - `POST /api/v1/market-prices/gemini-search` (Gemini Google Search grounding)
  - `GET /api/v1/ai/copilot/feature-flags`
  - `POST /api/v1/ai/copilot/public-assist`
  - `POST /api/v1/ai/copilot/leaf-scan`
  - `POST /api/v1/ai/copilot/ocr-scan`
  - `POST /api/v1/ai/copilot/quality-grade`
  - `POST /api/v1/ai/copilot/translate`
  - `POST /api/v1/ai/copilot/chat-assist`
  - `POST /api/v1/auth/agent-callback`

## Deployment Commands
```bash
# Deploy Hosting & Rules
firebase deploy --only hosting --project krishiai-web-2026

# Deploy Cloud Functions Server (requires Blaze plan enabled on krishiai-web-2026)
firebase deploy --only functions --project krishiai-web-2026

# Deploy Firestore & Storage Rules (after enabling Firestore & Storage in Console)
firebase deploy --only firestore,storage --project krishiai-web-2026
```
