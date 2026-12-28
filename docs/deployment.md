# Deployment & Replica-Set Guide

## 1. MongoDB Replica Set (Required for Transactions)

In production/staging, run MongoDB as a replica set (e.g. `rs0` or MongoDB Atlas) and set:

```env
MONGODB_URI=mongodb://<user>:<pass>@<host>:27017/smart_workshop?replicaSet=rs0
```

## 2. Production Environment Variables

- `NODE_ENV=production`
- `SESSION_SECRET` — at least 32 cryptographically random bytes
- `COOKIE_SECURE=true` (requires HTTPS)
- `COOKIE_SAME_SITE=lax` (or `none` if frontend/backend are on different origins over HTTPS)
- `CORS_ORIGINS` — exact origins of `apps/web` and `apps/admin`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`
- `UPLOAD_DIR`, `CERTIFICATE_DIR` — persistent private storage outside any public web root

## 3. Build, Seed & Backup

```powershell
cd backend
npm ci
npm run build
npm run seed:admin
npm start
```

Configure automated daily `mongodump` backups plus private storage volume snapshots, and verify restore regularly on a staging database.
