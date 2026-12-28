# Swagger UI & Backend API Test Report

**Date:** 2026-12-28  
**Backend Port:** `5000`  
**Swagger UI URL:** `http://localhost:5000/api-docs`  
**OpenAPI Spec URL:** `http://localhost:5000/api-docs.json`  
**Status:** **READY FOR FRONTEND INTEGRATION**

---

## 1. Swagger Integration Checks

| Check | Result |
| --- | --- |
| `GET /api-docs/` serves Swagger UI HTML (`200`) | Passed |
| `GET /api-docs.json` serves OpenAPI `3.0.3` JSON (`200`) | Passed |
| Server URL matches configured port & prefix (`/api/v1`) | Passed |
| Security schemes match backend (`cookieAuth` + `csrfToken`, no bearer auth) | Passed |
| Helmet CSP allows Swagger UI on `/api-docs` while staying strict elsewhere | Passed |
| Production access gated via `SWAGGER_ENABLED` (default `false` in production) | Passed |
| Total documented operations matching actual routes | **78 / 78** |

---

## 2. Automated Test Suite Results

Command: `cd backend && npm run build && npm test`  
Dedicated MongoDB test databases (dropped after runs): `smart_workshop_test`, `smart_workshop_e2e_test`, `smart_workshop_security_test`, `smart_workshop_swagger_test`.

| Suite | File | Result |
| --- | --- | --- |
| Phase 2 – Authentication & Authorization | `backend/tests/phase2.auth.test.ts` | Passed |
| Phases 3–8 – Full Backend Integration & E2E Workflow | `backend/tests/phase3_8.e2e.test.ts` | Passed |
| Security Regression, 5-Role Matrix, Workflows & 75% Certificate Eligibility | `backend/tests/security_roles_workflows.test.ts` | Passed |
| Swagger UI Integration, 17-Step Workflow & Negative Testing | `backend/tests/swagger_and_negative.test.ts` | Passed |

- **TypeScript Build (`tsc`):** Passed (`exit code 0`)
- **Total Tests:** 25
- **Passed:** 25
- **Failed:** 0
- **Cancelled:** 0
- **Skipped:** 0

---

## 3. 17-Step End-to-End Workflow Results

Executed in `backend/tests/swagger_and_negative.test.ts` against `smart_workshop_swagger_test`:

1. Administrator login — Passed (`200`, `sw.sid` + `sw.csrf` + `csrfToken`)
2. Create workshop — Passed (`201 Draft`)
3. Assign Trainer A — Passed (`200`)
4. Create 4 workshop sessions — Passed (`201`)
5. Verify session-level Trainer override (Trainer B overrides Session 2; Trainer A denied `403`, Trainer B allowed `201`) — Passed
6. Assign Coordinator A — Passed (`200`)
7. Publish workshop — Passed (`200`)
8. Student registration & login — Passed (`201` / `200`)
9. Workshop enrollment (capacity 3) — Passed (`201`)
10. QR ticket generation (`data:image/png;base64,...`) — Passed (`200`)
11. Coordinator attendance marking — Passed (`201`)
12. Attendance finalization — Passed (`200`)
13. Certificate eligibility calculation (2 eligible: 75% & 100%) — Passed (`200`)
14. Administrator certificate approval (`submit-batch` → `issue-batch`) — Passed (`201` / `200`)
15. Certificate PDF generation (`%PDF` header verified) — Passed (`200`)
16. Public certificate verification (`Valid`) — Passed (`200`)
17. Certificate revocation & re-verification (`Revoked`) — Passed (`200`)

---

## 4. Negative Testing Matrix

| Negative Case | Expected | Actual | Result |
| --- | :---: | :---: | :---: |
| Invalid login credentials | `401` | `401` | Passed |
| Missing required fields (`POST /auth/register`) | `400` | `400` | Passed |
| Unauthorized API access (`GET /workshops`) | `401` | `401` | Passed |
| Invalid role permissions (Student `POST /workshops`) | `403` | `403` | Passed |
| Duplicate registration | `409` | `409` | Passed |
| Workshop capacity exceeded | `409` | `409` | Passed |
| Cancelled registration meeting link access (`/my` & `/ticket`) | Stripped / `''` | Stripped / `''` | Passed |
| Cancelled ticket QR check-in | `400` | `400` | Passed |
| Duplicate manual attendance | `409` | `409` | Passed |
| Duplicate QR scan | `200` (`duplicate: true`) | `200` | Passed |
| Unassigned Coordinator access across protected endpoints | `403` | `403` | Passed |
| Unauthorized audit-log access (Coordinator) | `403` | `403` | Passed |
| Audit-log mutation/deletion at Mongoose level | Throws `immutable` error | Throws | Passed |
| Certificate eligibility below 75% (50%) | `400 NOT_ELIGIBLE` | `400` | Passed |
| Certificate eligibility with Excused counted as Present (2 Present + 2 Excused = 50%) | `400 NOT_ELIGIBLE` | `400` | Passed |
| Certificate eligibility exactly at 75% (3/4) | Eligible & issued | Issued | Passed |
| Certificate eligibility above 75% (4/4 = 100%) | Eligible & issued | Issued | Passed |
| Certificate issuance by Coordinator without Admin approval | `403 FORBIDDEN` | `403` | Passed |
| Disallowed CORS origin | `403 CORS_ORIGIN_DENIED` | `403` | Passed |
| Visitor/Student requesting `?includeInactive=true` categories | `403 FORBIDDEN` | `403` | Passed |

---

## 5. Remaining Notes (Non-Blocking)

- No separate `POST /certificates/{id}/approve` endpoint exists; Administrators approve and issue atomically via `POST /certificates/issue` or `POST /certificates/issue-batch` (after optional Coordinator `POST /certificates/submit-batch`).
- `backend/.env` is not committed (use `backend/.env.example` to configure local/production env vars including `SESSION_SECRET`, `MONGODB_URI` replica set, and `SWAGGER_ENABLED`).
- `npm audit` reported transitive advisories from `swagger-jsdoc`/dev tooling (`glob@11` deprecation warning); monitor and upgrade when compatible versions are released.
- Interactive browser clicking through Swagger UI was not executed manually in a browser tab; `/api-docs/`, `/api-docs.json`, and all 78 operations' underlying routes were verified programmatically via HTTP requests against live Express servers.
