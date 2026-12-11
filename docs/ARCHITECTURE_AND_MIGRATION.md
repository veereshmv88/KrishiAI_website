# KrishiAI — Architecture Audit & Firebase (`krishiai-f3320`) Migration Plan

## 1. Existing Project Audit Summary
- **Existing Static Web App (Root)**: Built in HTML5, CSS3, and Vanilla ES Modules (`index.html`, `js/app.js`, `js/modules/farmer.js`, `js/modules/buyer.js`, `js/modules/chat.js`, `js/modules/admin.js`, `js/modules/checkout.js`).
- **Legacy Firebase Dependencies**: `js/services/db.js` previously used Firebase v10.12.2 Modular SDK (Auth, Firestore, Storage) with `firebase/firestore.rules` and `firebase/storage.rules`.
- **Legacy Gemini Integration**: `js/services/ai.js` called `generativelanguage.googleapis.com` from the client when a user configured a key in `localStorage`.
- **Identified Gaps Resolved in New SaaS Architecture**:
  1. Moved primary database and business logic out of client-side Firebase into an authoritative **Node.js + TypeScript + Express + PostgreSQL + Prisma** backend (`/api/v1`).
  2. Secured **Gemini API key** strictly on the central backend (`backend/.env`), routed exclusively via `POST /api/v1/ai/copilot` (`gemini-flash-latest` with `X-goog-api-key`).
  3. Replaced client-side stock updates with **atomic PostgreSQL transactions** (`prisma.$transaction`) using conditional stock decrement (`quantity >= requested`) and idempotency keys.
  4. Split frontend deployments into independent `farmer-app/`, `buyer-app/`, and `admin-app/` connected to one central API and Socket.IO server.

## 2. Non-Destructive Firebase Migration Workflow
Legacy Firebase project `krishiai-f3320` remains untouched as a migration source until verification completes:
1. Export Firestore collections (`users`, `listings`, `orders`, `chats`, `messages`, `farmLogs`) to JSON.
2. Run dry-run validation:
   ```bash
   cd backend
   DRY_RUN=true FIREBASE_EXPORT_JSON=./firebase-export.json npm run migrate:firebase
   ```
3. Execute PostgreSQL upsert (preserving `legacy_firebase_uid` and `legacy_firebase_id` mappings):
   ```bash
   DRY_RUN=false FIREBASE_EXPORT_JSON=./firebase-export.json npm run migrate:firebase
   ```
4. Migrate Firebase Storage objects into S3-compatible bucket (`S3_BUCKET`) and verify document URLs + row counts.
5. **Rollback Strategy**: Keep `krishiai-f3320` read-only during cutover; do not delete Firebase collections until PostgreSQL row counts, ownership checks, and login flows pass acceptance testing.
