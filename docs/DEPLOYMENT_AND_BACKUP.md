# KrishiAI Deployment, Security & Database Recovery Guide

## 1. Independent Application Deployments
- **Central Backend (`backend/`)**: Deploy to Railway, Render, Fly.io, AWS ECS, or Cloud Run with managed PostgreSQL + Redis + S3/R2.
  - Set `NODE_ENV=production`, strong `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `DATABASE_URL`, `GEMINI_API_KEY`, `CORS_ORIGINS`, and S3 credentials.
  - Run `npx prisma migrate deploy` during release.
- **Farmer App (`farmer-app/`)**: Deploy as static site (`farmer.krishiai.com`). Set `API_BASE_URL` to `https://api.krishiai.com/api/v1`.
- **Buyer App (`buyer-app/`)**: Deploy as static site (`buyer.krishiai.com`). Set `API_BASE_URL` to `https://api.krishiai.com/api/v1`.
- **Admin App (`admin-app/`)**: Deploy behind VPN/allowlisted origin (`admin.krishiai.com`). Never allow admin self-registration.

## 2. Security Checklist
- Argon2id password hashing (`memoryCost: 19456`, `timeCost: 2`).
- Short-lived JWT access tokens + rotating SHA-256-hashed refresh tokens with reuse detection and session revocation.
- Central RBAC (`requireRole`) and ownership verification on every protected route.
- CORS origin allowlist (`CORS_ORIGINS`), Helmet HTTP headers, Zod request validation, and API rate limiting.
- Gemini API key stored strictly in server environment secrets — zero exposure in frontend HTML/JS.

## 3. PostgreSQL Backup & Recovery
- **Daily Automated Backup**:
  ```bash
  pg_dump "$DATABASE_URL" --format=custom --file="krishiai_$(date +%F).dump"
  ```
- **Restore Procedure**:
  ```bash
  pg_restore --clean --if-exists --dbname="$DATABASE_URL" krishiai_YYYY-MM-DD.dump
  ```
