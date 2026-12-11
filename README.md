# KrishiAI — All-in-One Smart Agricultural SaaS Platform

**ONE PLATFORM. THREE INDEPENDENT FRONTENDS. ONE CENTRAL BACKEND. ONE SHARED POSTGRESQL DATABASE. ONE CENTRAL KRISHIAI COPILOT.**

## Repository Architecture

- `backend/` — Independent Central SaaS Backend (Node.js, TypeScript, Express, PostgreSQL, Prisma, Argon2id, JWT + Refresh Token Rotation, Socket.IO, Swagger/OpenAPI, S3-compatible storage, Central Gemini Copilot `/api/v1/ai/copilot`).
- `farmer-app/` — Independently deployable Farmer SaaS Web App (Dashboard, Farms, Crops, Calendar, Expenses, Income/Profit, Marketplace Listings, Orders, Weather, Messaging, KrishiAI Copilot).
- `buyer-app/` — Independently deployable Buyer SaaS Web App (Dashboard, Discover Crops, Marketplace Filters, Supplier Discovery, Purchase Requests, Orders & 10-Method Payment Prototype, Saved Listings, Messaging, KrishiAI Copilot).
- `admin-app/` — Independently deployable Administrator Governance Console (User Verification/Suspension, Listing Moderation, Order Monitoring, Support Tickets, AI/API Monitoring, Audit Logs).
- `index.html`, `css/`, `js/`, `firebase/` — Preserved legacy static web application & Firebase `krishiai-f3320` security rules/reference.

## Quick Start

1. Start PostgreSQL, Redis, MinIO & Central Backend:
   ```bash
   docker compose up -d
   ```
   Or run the backend directly once PostgreSQL is running:
   ```bash
   cd backend
   cp .env.example .env
   npm install
   npx prisma migrate deploy
   npm run dev
   ```
   API Docs: `http://localhost:4000/api/docs`

2. Serve the 3 Independent Frontends (or deploy each folder independently):
   ```bash
   npx serve farmer-app -l 5171
   npx serve buyer-app  -l 5172
   npx serve admin-app  -l 5173
   ```

See `docs/ARCHITECTURE_AND_MIGRATION.md` and `docs/DEPLOYMENT_AND_BACKUP.md` for full migration, security, and backup procedures.
