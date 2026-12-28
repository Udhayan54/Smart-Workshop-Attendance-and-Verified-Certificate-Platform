# API Documentation — Smart Workshop Attendance and Verified Certificate Platform

## Overview

- **Backend Base URL:** `http://localhost:5000/api/v1`
- **Swagger UI:** `http://localhost:5000/api-docs`
- **OpenAPI 3.0.3 JSON (Live):** `http://localhost:5000/api-docs.json`
- **Legacy Static OpenAPI JSON:** `http://localhost:5000/api/v1/docs.json`
- **Health Check:** `http://localhost:5000/api/v1/health`
- **Total Documented Operations:** 78 (across all 18 functional areas)

> Full interactive schemas, request/response examples, and status codes are served directly by Swagger UI at `/api-docs`. Detailed module-by-module markdown reference is also maintained in [docs/api.md](docs/api.md).

## Authentication & Security Model

- **Session Cookie:** HTTP-only `sw.sid` cookie (`SESSION_NAME`) issued by `POST /api/v1/auth/login`. Stored as a SHA-256 hash in MongoDB (`sessionsAuth`). Re-login revokes any previous session (session fixation protection).
- **CSRF Protection:** `sw.csrf` cookie + `x-csrf-token` header required on every authenticated `POST`, `PATCH`, `PUT`, and `DELETE` request. Token is returned as `data.csrfToken` on login and can be rotated via `GET /api/v1/auth/csrf`.
- **Bearer Tokens:** **Not supported** by this backend.
- **Swagger UI Production Access:** Controlled by `SWAGGER_ENABLED` env var. Defaults to `true` in `development`/`test` and `false` in `production`.

## Role Permissions Matrix (5 Roles)

| Capability | Visitor | Student | Trainer | Coordinator | Administrator |
| --- | :---: | :---: | :---: | :---: | :---: |
| Browse published workshops & verify certificates | Yes | Yes | Yes | Yes | Yes |
| Register student account / submit contact form | Yes | Yes | Yes | Yes | Yes |
| View inactive categories (`?includeInactive=true`) | No (403) | No (403) | No (403) | No (403) | Yes |
| Register/cancel workshop, view own QR ticket & meeting link (Confirmed only) | No (401) | Yes | No (403) | No (403) | No (403) |
| View own attendance, eligibility, certificates | No (401) | Yes | No (403) | No (403) | No (403) |
| Mark QR/manual attendance & view roster | No (401) | No (403) | Session-authorized* | Assigned workshop | Yes (all) |
| Create/update workshops, sessions, finalize attendance | No (401) | No (403) | No (403) | Assigned workshop** | Yes (all) |
| Assign Trainers/Coordinators (`PATCH /workshops/:id/staff`) | No (401) | No (403) | No (403) | No (403) | Yes |
| Submit certificate approval batch (`submit-batch`) | No (401) | No (403) | No (403) | Assigned workshop | Yes |
| Issue, retry, revoke certificates | No (401) | No (403) | No (403) | No (403) | Yes |
| Dashboard & CSV reports | No (401) | No (403) | No (403) | Assigned workshop | Yes (all) |
| Manage staff users, CMS content, global settings, view audit logs | No (401) | No (403) | No (403) | No (403) | Yes |

\* If `session.trainerId` is set, only that Trainer is authorized for the session; otherwise Trainers in `workshop.trainerIds` are authorized.  
\** Coordinators can update assigned workshops via `PATCH /workshops/:id` but **cannot** create/publish/complete/cancel/archive workshops or modify `trainerIds`/`coordinatorIds`.

## Module Coverage (78 Existing Operations)

| Module | Endpoints Count | Base Path(s) |
| --- | :---: | --- |
| System & Health | 2 | `/health`, `/docs.json` |
| Authentication | 7 | `/auth/*` |
| Users & Roles | 6 | `/users/*` |
| Categories | 5 | `/categories/*` |
| Workshops & Staff Assignment | 13 | `/workshops/*` |
| Workshop Sessions | 3 | `/sessions/*` |
| Registrations & QR Tickets | 7 | `/registrations/*` |
| Attendance & Finalization | 7 | `/attendance/*` |
| Certificates (Eligibility, Approval, Issue, Verify, Revoke) | 10 | `/certificates/*` |
| Dashboard Analytics & Reports | 4 | `/reports/*` |
| Support Tickets | 6 | `/support/contact`, `/support/tickets/*` |
| Notifications | 2 | `/support/notifications/*` |
| CMS Content & Platform Settings | 4 | `/support/content/*`, `/support/settings` |
| Audit Logs (read-only, append-only) | 1 | `/support/audit-logs` |
| **Total** | **78** | — |

## Missing / Not-Implemented Endpoints Note

- There are **no** separate `POST /certificates/{id}/approve` or `DELETE` endpoints; Admin approval and PDF issuance happen atomically via `POST /certificates/issue` (single) or `POST /certificates/issue-batch` (batch) after optional Coordinator `POST /certificates/submit-batch`.
- There are **no** write/update/delete endpoints for audit logs by design (strictly append-only, immutable).
- There are **no** bearer/JWT endpoints by design (HTTP-only session cookie + CSRF).
