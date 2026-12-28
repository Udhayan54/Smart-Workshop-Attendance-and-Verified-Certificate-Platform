# Smart Workshop Attendance and Verified Certificate Platform — API Documentation

## Base URL & Server Configuration

| Setting | Default Value | Environment Variable |
| --- | --- | --- |
| Backend Port | `5000` | `PORT` |
| API Prefix | `/api/v1` | `API_PREFIX` |
| Base URL | `http://localhost:5000/api/v1` | — |
| OpenAPI Spec | `http://localhost:5000/api/v1/docs.json` | — |
| Health Check | `http://localhost:5000/api/v1/health` | — |

## Authentication, Sessions, CSRF & CORS

### Session Authentication
- Login issues an **HTTP-only** session cookie (`sw.sid`, configurable via `SESSION_NAME`) stored as a SHA-256 hash in MongoDB (`sessionsAuth`).
- Frontend requests to protected endpoints **must** include credentials (`credentials: 'include'` in `fetch`, or `withCredentials: true` in Axios).
- Cookie defaults: `HttpOnly=true`, `SameSite=lax` (`COOKIE_SAME_SITE`), `Secure=false` in dev (`COOKIE_SECURE=true` in production over HTTPS), TTL `24h` (`SESSION_TTL_HOURS`).
- Re-logging in revokes the previous session cookie (session fixation protection).

### CSRF Protection
- On login, the server also sets a readable CSRF cookie (`sw.csrf`) and returns `data.csrfToken` in the JSON response.
- Every authenticated **state-changing** request (`POST`, `PATCH`, `PUT`, `DELETE`) must send:
  - Cookie: `sw.sid` and `sw.csrf` (automatically attached with `credentials: 'include'`)
  - Header: `x-csrf-token: <csrfToken>`
- To rotate/refresh the CSRF token while logged in: `GET /api/v1/auth/csrf`.
- Missing, mismatched, or session-unbound CSRF tokens return `403` with `CSRF_MISSING` or `CSRF_INVALID`.

### CORS Configuration
- Allowed origins are read from `CORS_ORIGINS` (comma-separated).
- Defaults:
  - `http://localhost:3000` (`WEB_APP_URL` — Public Website & Student Portal)
  - `http://localhost:3001` (`ADMIN_APP_URL` — Admin CRM)
- `credentials: true` is enabled.
- Requests with no `Origin` header (e.g., curl, server-to-server) are allowed.
- Disallowed browser origins are rejected with `403 CORS_ORIGIN_DENIED`.

### Standard Response Envelopes

**Success:**
```json
{
  "success": true,
  "message": "Operation succeeded",
  "data": {},
  "meta": { "page": 1, "limit": 20, "total": 1 }
}
```

**Error:**
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable description",
    "details": {}
  }
}
```

Common error codes: `UNAUTHORIZED` (401), `SESSION_INVALID` (401), `ACCOUNT_INACTIVE` (401), `FORBIDDEN` (403), `WORKSHOP_ACCESS_DENIED` (403), `CSRF_MISSING` (403), `CSRF_INVALID` (403), `CORS_ORIGIN_DENIED` (403), `VALIDATION_ERROR` (400), `INVALID_ID` (400), `NOT_FOUND` (404), `EMAIL_EXISTS` (409), `DUPLICATE_REGISTRATION` (409), `WORKSHOP_FULL` (409), `DUPLICATE_ATTENDANCE` (409), `DUPLICATE_CERTIFICATE` (409), `CERTIFICATE_REVOKED` (403/400), `NOT_ELIGIBLE` (400), `RATE_LIMITED` (429).

---

## Endpoints Reference

### 1. System & Health

| Method | Endpoint | Auth | Allowed Roles | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/health` | Public | All | Service and MongoDB health status (`200` healthy, `503` degraded). |
| `GET` | `/docs.json` | Public | All | Raw OpenAPI 3.0.3 JSON specification. |

### 2. Authentication (`/auth`)

| Method | Endpoint | Auth / CSRF | Allowed Roles | Description |
| --- | --- | --- | --- | --- |
| `POST` | `/auth/register` | Public (rate limited) | Visitor | Student self-registration. Role is always forced to `Student`. |
| `POST` | `/auth/login` | Public (rate limited) | All | Authenticate and issue `sw.sid` + `sw.csrf` cookies and `csrfToken`. |
| `POST` | `/auth/logout` | Auth + CSRF | Authenticated | Revoke server-side session and clear cookies. |
| `GET` | `/auth/me` | Auth | Authenticated | Return current authenticated user profile. |
| `GET` | `/auth/csrf` | Auth | Authenticated | Rotate and return a new CSRF token. |
| `POST` | `/auth/forgot-password` | Public (rate limited) | All | Always returns generic `200`; emails reset link if account exists. |
| `POST` | `/auth/reset-password` | Public (rate limited) | All | Reset password using single-use token; revokes existing sessions. |

**Request example — `POST /auth/login`:**
```json
{
  "email": "student@example.com",
  "password": "Password123"
}
```

**Response example (`200 OK`):**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": {
      "id": "67...",
      "name": "Alice Student",
      "email": "student@example.com",
      "role": "Student",
      "phone": "",
      "institution": "",
      "department": "",
      "status": "active"
    },
    "csrfToken": "<64-char-hex-token>",
    "expiresAt": "2026-12-29T08:00:00.000Z"
  }
}
```

### 3. Users (`/users`)

| Method | Endpoint | Auth / CSRF | Allowed Roles | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/users/me` | Auth | Authenticated | Get own profile. |
| `PATCH` | `/users/me` | Auth + CSRF | Authenticated | Update own `name`, `phone`, `institution`, `department`. |
| `POST` | `/users/staff` | Auth + CSRF | Administrator | Create `Trainer`, `Coordinator`, or `Administrator` account. |
| `GET` | `/users` | Auth | Administrator | List all users. |
| `GET` | `/users/:id` | Auth | Self or Administrator | Retrieve user by ID. |
| `PATCH` | `/users/:id/status` | Auth + CSRF | Administrator | Update status (`active`, `inactive`, `suspended`). |

### 4. Categories (`/categories`)

| Method | Endpoint | Auth / CSRF | Allowed Roles | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/categories` | Public (`?includeInactive=true` Admin only) | All (active only) / Administrator (all) | List categories. Non-admins requesting `includeInactive=true` receive `403`. |
| `GET` | `/categories/:id` | Public | All | Get category by ID or slug. |
| `POST` | `/categories` | Auth + CSRF | Administrator | Create category. |
| `PATCH` | `/categories/:id` | Auth + CSRF | Administrator | Update category. |
| `POST` | `/categories/:id/archive` | Auth + CSRF | Administrator | Set `isActive: false`. |

### 5. Workshops (`/workshops`)

| Method | Endpoint | Auth / CSRF | Allowed Roles | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/workshops/public` | Public | All | List `Published` workshops (no `onlineMeetingLink`). Supports `categoryId`, `search`, `page`, `limit`. |
| `GET` | `/workshops/public/:idOrSlug` | Public | All | Single `Published` workshop with non-cancelled sessions (no `onlineMeetingLink`). |
| `GET` | `/workshops` | Auth | Admin (all), Coordinator (assigned), Trainer (assigned) | List workshops including `onlineMeetingLink`. |
| `GET` | `/workshops/:id` | Auth | Admin, assigned Coordinator, assigned Trainer | Get workshop details and sessions. |
| `POST` | `/workshops` | Auth + CSRF | Administrator | Create `Draft` workshop. |
| `PATCH` | `/workshops/:id` | Auth + CSRF | Admin, assigned Coordinator | Update workshop details. **Cannot modify `trainerIds`/`coordinatorIds` here.** |
| `PATCH` | `/workshops/:id/staff` | Auth + CSRF | Administrator | Assign active `Coordinator` and `Trainer` users. |
| `POST` | `/workshops/:id/image` | Auth + CSRF | Admin, assigned Coordinator | Upload banner image (`multipart/form-data`, field `image`, JPEG/PNG/WebP ≤ 5MB). |
| `GET` | `/workshops/:id/image` | Public (Published only) | All | Serve workshop banner image. |
| `POST` | `/workshops/:id/publish` | Auth + CSRF | Administrator | Publish `Draft` workshop (requires ≥ 1 non-cancelled session; venue for offline/hybrid). |
| `POST` | `/workshops/:id/complete` | Auth + CSRF | Administrator | Mark workshop `Completed`. |
| `POST` | `/workshops/:id/cancel` | Auth + CSRF | Administrator | Mark workshop `Cancelled`. |
| `POST` | `/workshops/:id/archive` | Auth + CSRF | Administrator | Mark workshop `Archived`. |

### 6. Sessions (`/sessions`)

| Method | Endpoint | Auth / CSRF | Allowed Roles | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/sessions` | Auth | Admin (all), Coordinator (assigned workshops), Trainer (session override or inherited workshop sessions) | List sessions. Validates `?workshopId`. |
| `POST` | `/sessions` | Auth + CSRF | Admin, assigned Coordinator | Create session. Optional `trainerId` must be an active `Trainer` (overrides workshop trainer). |
| `PATCH` | `/sessions/:id` | Auth + CSRF | Admin, assigned Coordinator | Update non-finalized session. Optional `trainerId` override validated as active `Trainer` (or `null` to inherit). |

### 7. Registrations (`/registrations`)

| Method | Endpoint | Auth / CSRF | Allowed Roles | Description |
| --- | --- | --- | --- | --- |
| `POST` | `/registrations` | Auth + CSRF | Student | Register for a `Published` workshop with atomic seat reservation. |
| `GET` | `/registrations/my` | Auth | Student | List own registrations. **`onlineMeetingLink` is stripped for non-`Confirmed` (e.g., `Cancelled`) registrations.** |
| `GET` | `/registrations/:id/ticket` | Auth | Owning Student, Admin, assigned Coordinator | Return QR ticket data URL. **`onlineMeetingLink` is empty string when status is not `Confirmed`.** |
| `POST` | `/registrations/:id/cancel` | Auth + CSRF | Owning Student (before cutoff), Admin, assigned Coordinator | Cancel registration and atomically release seat once. Body: `{ "reason": "..." }`. |
| `POST` | `/registrations/:id/resend-email` | Auth + CSRF | Owning Student, Admin, assigned Coordinator | Resend ticket email (max 3 attempts; blocked if cancelled). |
| `GET` | `/registrations` | Auth | Admin, assigned Coordinator | List registrations (`?workshopId`, `?status`). |
| `GET` | `/registrations/export` | Auth | Admin, assigned Coordinator | Export registration roster CSV (`?workshopId` validated). |

**Request example — `POST /registrations`:**
```json
{
  "workshopId": "67...",
  "certificateConsent": true
}
```

### 8. Attendance (`/attendance`)

| Method | Endpoint | Auth / CSRF | Allowed Roles | Description |
| --- | --- | --- | --- | --- |
| `POST` | `/attendance/check-in` | Auth + CSRF | Admin, assigned Coordinator, session-authorized Trainer | QR ticket check-in inside check-in window. Duplicate returns `200` with `duplicate: true`. |
| `POST` | `/attendance/manual` | Auth + CSRF | Admin, assigned Coordinator, session-authorized Trainer | Manual attendance mark (`Present`, `Absent`, `Excused`). Duplicate returns `409 DUPLICATE_ATTENDANCE`. |
| `PATCH` | `/attendance/:id/correct` | Auth + CSRF | Admin, assigned Coordinator | Correct attendance with mandatory `reason` (audited). |
| `POST` | `/attendance/sessions/:sessionId/finalize` | Auth + CSRF | Admin, assigned Coordinator | Auto-mark unmarked confirmed students `Absent` and lock session as `Finalized`. |
| `GET` | `/attendance/sessions/:sessionId/roster` | Auth | Admin, assigned Coordinator, session-authorized Trainer | Session roster with attendance status. |
| `GET` | `/attendance/my/:workshopId` | Auth | Student | Own attendance records and eligibility calculation (`Excused` is **not** counted as `Present`). |
| `GET` | `/attendance/workshops/:workshopId/eligibility` | Auth | Admin, assigned Coordinator | Eligibility breakdown for all confirmed students in workshop. |

> **Trainer Override Rule:** If a session sets `trainerId`, **only** that trainer (plus assigned Coordinators and Administrators) may access or mark attendance for that session. If `session.trainerId` is `null`, trainers listed in `workshop.trainerIds` are authorized.

### 9. Certificates (`/certificates`)

| Method | Endpoint | Auth / CSRF | Allowed Roles | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/certificates/verify/:certificateId` | Public | All | Returns `Valid`, `Revoked`, or `Not found`. No email/phone. Masks participant name unless `consentToDisplayName` is `true`. |
| `GET` | `/certificates/my` | Auth | Student | List own certificates. |
| `GET` | `/certificates/workshops/:workshopId/eligible` | Auth | Admin, assigned Coordinator | List eligible students (`attendancePercentage >= eligibilityPercentage`). |
| `POST` | `/certificates/submit-batch` | Auth + CSRF | Admin, assigned Coordinator | Submit eligible students as `PendingApproval` (requires `Completed` workshop & all sessions `Finalized`). |
| `POST` | `/certificates/issue` | Auth + CSRF | Administrator | Issue single certificate PDF (validates eligibility, finalized sessions, and `Completed` workshop). |
| `POST` | `/certificates/issue-batch` | Auth + CSRF | Administrator | Batch issue all eligible/pending certificates for a workshop. |
| `POST` | `/certificates/:id/retry` | Auth + CSRF | Administrator | Retry PDF generation keeping the same `certificateId` (blocked if `Revoked`). |
| `GET` | `/certificates/:id/download` | Auth | Owning Student, Admin, assigned Coordinator | Download PDF (`403 CERTIFICATE_REVOKED` if revoked). |
| `POST` | `/certificates/:id/revoke` | Auth + CSRF | Administrator | Revoke certificate with mandatory `reason` (audited). |
| `GET` | `/certificates` | Auth | Admin, assigned Coordinator | List certificates (`?workshopId` validated, `?status`). |

**Response example — `GET /certificates/verify/CERT-2026-1A2B3C4D`:**
```json
{
  "success": true,
  "message": "Certificate verification status: Valid",
  "data": {
    "status": "Valid",
    "certificate": {
      "certificateId": "CERT-2026-1A2B3C4D",
      "participantName": "A**** S****",
      "workshopTitle": "Security & Certs Workshop",
      "issuedAt": "2026-12-28T08:30:00.000Z"
    }
  }
}
```

### 10. Reports (`/reports`)

| Method | Endpoint | Auth | Allowed Roles | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/reports/dashboard` | Auth | Admin (global), Coordinator (scoped to assigned workshops) | Live dashboard metrics from MongoDB. |
| `GET` | `/reports/registrations` | Auth | Admin, assigned Coordinator | Registration report (`?format=csv`, `?workshopId`, `?categoryId`, `?from`, `?to`). |
| `GET` | `/reports/attendance` | Auth | Admin, assigned Coordinator | Attendance report (`?format=csv`, `?workshopId`, `?categoryId`, `?from`, `?to`). |
| `GET` | `/reports/certificates` | Auth | Admin, assigned Coordinator | Certificate report (`?format=csv`, `?workshopId`, `?categoryId`, `?from`, `?to`). |

### 11. Support, Notifications, Content, Settings & Audit (`/support`)

| Method | Endpoint | Auth / CSRF | Allowed Roles | Description |
| --- | --- | --- | --- | --- |
| `POST` | `/support/contact` | Public (rate limited + honeypot) | All | Submit contact form inquiry. |
| `POST` | `/support/tickets` | Auth + CSRF | Authenticated | Create support ticket. |
| `GET` | `/support/tickets` | Auth | Student/Trainer (own), Admin/Coordinator (all) | List tickets. |
| `POST` | `/support/tickets/:id/reply` | Auth + CSRF | Owner, Admin, Coordinator | Reply to ticket. |
| `PATCH` | `/support/tickets/:id/assign` | Auth + CSRF | Admin, Coordinator | Assign ticket to staff. |
| `POST` | `/support/tickets/:id/resolve` | Auth + CSRF | Owner, Admin, Coordinator | Mark ticket `Resolved`. |
| `POST` | `/support/tickets/:id/reopen` | Auth + CSRF | Owner, Admin, Coordinator | Mark ticket `Reopened`. |
| `GET` | `/support/notifications` | Auth | Authenticated | List own notifications (latest 50). |
| `PATCH` | `/support/notifications/:id/read` | Auth + CSRF | Owner | Mark notification as read. |
| `GET` | `/support/content/:key` | Public | All | Read published CMS content block. |
| `PUT` | `/support/content` | Auth + CSRF | Administrator | Create/update CMS content block. |
| `GET` | `/support/settings` | Auth | Administrator | Read global platform settings. |
| `PATCH` | `/support/settings` | Auth + CSRF | Administrator | Update global platform settings. |
| `GET` | `/support/audit-logs` | Auth | Administrator | Read-only searchable append-only audit logs (`?action`, `?entityType`, `?entityId`, `?limit`). |

---

## Frontend Integration Quickstart

```ts
// Example fetch helper for apps/web (http://localhost:3000) and apps/admin (http://localhost:3001)
const API_BASE_URL = 'http://localhost:5000/api/v1';

export async function apiRequest(path: string, options: RequestInit = {}, csrfToken?: string) {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (csrfToken && options.method && !['GET', 'HEAD', 'OPTIONS'].includes(options.method.toUpperCase())) {
    headers.set('x-csrf-token', csrfToken);
  }
  return fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include', // Required for sw.sid and sw.csrf cookies
  });
}
```
