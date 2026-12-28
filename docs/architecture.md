# Architecture Overview

Modular monolithic REST API under `backend/src/`:

- `config/` — Typed Zod environment config, Pino redacted logger, Mongoose DB connection
- `common/` — `AppError`, consistent response helpers, `requireAuth` / `requireCsrf` / `requireRoles` / `requireSelfOrRoles`, Zod validator, immutable `auditLogs`, safe CSV exporter, replica-set-aware `withTransaction`, safe Multer file storage
- `modules/`
  - `auth/` — Registration, login, logout, session fixation protection, password resets (`sessionsAuth`, `passwordResets`)
  - `users/` — Profile management, Admin staff creation & status (`users`)
  - `categories/` — Workshop category CRUD & archiving (`categories`)
  - `workshops/` — Lifecycle (`Draft` → `Published` → `Completed`/`Cancelled`/`Archived`), staff assignments, safe image upload (`workshops`)
  - `sessions/` — Workshop sessions & check-in windows (`sessions`)
  - `registrations/` — Atomic seat reservation, unique ref & QR ticket, Nodemailer email tracking & retry (`registrations`)
  - `attendance/` — QR & manual marking, reason-required corrections, finalization, eligibility (`attendance`)
  - `certificates/` — PDFKit + QR generation, approval batch, idempotent retry, protected download, public verification, revocation (`certificates`)
  - `reports/` — Live DB dashboard summary, filtered JSON/CSV reports
  - `support/` — Contact form (honeypot + rate limit), support tickets, notifications, CMS content, global settings, read-only audit logs
- `seeders/` — Secure first-administrator seed script (`seedAdmin.ts`)
