# Smart Workshop Attendance and Verified Certificate Platform

Shared Node.js + Express + TypeScript + MongoDB backend API for both:
- `apps/web` — Public Website & Student Portal (Member 2)
- `apps/admin` — Admin CRM (Member 3)

API Base Prefix: `/api/v1`  
OpenAPI 3.0 Spec: [docs/openapi.json](docs/openapi.json) (also served live at `GET /api/v1/docs.json`)

## Quick Start (Backend)

```powershell
cd backend
npm install
copy .env.example .env
# Edit .env with your MongoDB URI, strong SESSION_SECRET, and SMTP credentials
npm run build
npm run dev
```

## Create First Administrator (Secure Seed Script)

```powershell
cd backend
$env:SEED_ADMIN_EMAIL="admin@yourdomain.com"
$env:SEED_ADMIN_PASSWORD="StrongPassword123!"
$env:SEED_ADMIN_NAME="Platform Administrator"
npm run seed:admin
```

## Scripts

- `npm run dev` — Run development server with watch mode
- `npm run build` — Compile TypeScript to `dist/`
- `npm start` — Run compiled production server
- `npm run typecheck` — Type-check without emitting files
- `npm test` — Run all automated backend test suites
- `npm run seed` — Idempotently seed 10 upcoming `Published` demo workshops (+ 8 categories, trainers, coordinators, and 2 sessions each)
- `npm run seed:demo` — Idempotently seed sample data across all 12 collections (development only)
- `npm run seed:admin` — Securely create the first Administrator and default settings (development only)

## Authentication & CSRF Integration

1. `POST /api/v1/auth/login` sets:
   - `sw.sid` — `HttpOnly` server-side session cookie
   - `sw.csrf` — CSRF cookie
   - Response body also includes `data.csrfToken`
2. Include `credentials: "include"` on frontend `fetch` calls.
3. Send `x-csrf-token: <csrfToken>` on all authenticated `POST`, `PUT`, `PATCH`, and `DELETE` requests.

## Scope Notes

Out-of-scope features intentionally excluded: payments, invoices, subscriptions, commissions, mobile apps, biometrics, marketplace, blockchain, AI recommendations, and microservices.
