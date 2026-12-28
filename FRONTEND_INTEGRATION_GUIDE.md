# Frontend Integration Guide

Applies to both:
- **Public Website & Student Portal (`apps/web`)**: `http://localhost:3000`
- **Admin CRM (`apps/admin`)**: `http://localhost:3001`

## 1. Backend URLs

| Service | URL |
| --- | --- |
| API Base URL | `http://localhost:5000/api/v1` |
| Health Check | `http://localhost:5000/api/v1/health` |
| Swagger UI | `http://localhost:5000/api-docs` |
| OpenAPI JSON Spec | `http://localhost:5000/api-docs.json` |

## 2. Starting the Backend Locally

```powershell
cd backend
npm ci
# Copy .env.example to .env and configure MONGODB_URI and SESSION_SECRET
Copy-Item .env.example .env
npm run dev
```

For production build:

```powershell
cd backend
npm run build
npm run seed:admin
npm start
```

## 3. Environment Variables (`backend/.env`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `test`, or `production` |
| `PORT` | `5000` | Backend HTTP port |
| `API_PREFIX` | `/api/v1` | API route prefix |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/smart_workshop` | MongoDB connection string (use replica set in prod for transactions) |
| `SESSION_SECRET` | dev fallback | Strong random secret (≥ 32 chars in production) |
| `SESSION_NAME` | `sw.sid` | HTTP-only session cookie name |
| `SESSION_TTL_HOURS` | `24` | Session expiry in hours |
| `COOKIE_SECURE` | `false` | Set `true` in production over HTTPS |
| `COOKIE_SAME_SITE` | `lax` | `lax`, `strict`, or `none` (use `none` + `COOKIE_SECURE=true` for cross-site HTTPS) |
| `WEB_APP_URL` | `http://localhost:3000` | Public Website URL (used in certificate verification QR URLs) |
| `ADMIN_APP_URL` | `http://localhost:3001` | Admin CRM URL |
| `CORS_ORIGINS` | `http://localhost:3000,http://localhost:3001` | Comma-separated allowed browser origins |
| `SWAGGER_ENABLED` | `true` in dev/test, `false` in prod | Enable/disable `/api-docs` and `/api-docs.json` |
| `RATE_LIMIT_WINDOW_MS` | `900000` | Rate limiter window (15 min) |
| `RATE_LIMIT_MAX` | `100` | Max requests per window per IP |

## 4. CORS & Cookie Credentials Configuration

The backend enables CORS with `credentials: true` for exact origins listed in `CORS_ORIGINS`. Disallowed browser origins receive `403 CORS_ORIGIN_DENIED`.

Every frontend HTTP client **must** send credentials:

```ts
// Fetch
fetch('http://localhost:5000/api/v1/auth/me', {
  credentials: 'include',
});

// Axios
const api = axios.create({
  baseURL: 'http://localhost:5000/api/v1',
  withCredentials: true,
});
```

## 5. Authentication & CSRF Flow

1. Call `POST /api/v1/auth/login` with `{ email, password }` and `credentials: 'include'`.
2. Backend sets:
   - `sw.sid` (HTTP-only session cookie — **not** accessible via JS)
   - `sw.csrf` (CSRF cookie)
3. Response JSON includes `data.user` and `data.csrfToken`. Store `csrfToken` in memory (or read the `sw.csrf` cookie).
4. On every authenticated **state-changing** request (`POST`, `PATCH`, `PUT`, `DELETE`), send header:
   ```
   x-csrf-token: <csrfToken>
   ```
5. On app load / refresh, call `GET /api/v1/auth/me` (with `credentials: 'include'`) to restore session state and `GET /api/v1/auth/csrf` if you need a fresh CSRF token.
6. On logout, call `POST /api/v1/auth/logout` with `x-csrf-token`.

### Reusable Fetch Helper

```ts
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000/api/v1';
let csrfToken: string | null = null;

export function setCsrfToken(token: string | null) {
  csrfToken = token;
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers);

  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (csrfToken && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    headers.set('x-csrf-token', csrfToken);
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    method,
    headers,
    credentials: 'include',
  });

  const payload = await res.json();
  if (!res.ok) {
    throw payload; // { success: false, error: { code, message, details } }
  }
  return payload as T;
}
```

## 6. Key Frontend Integration Notes

- **Private Meeting Links:** `onlineMeetingLink` is **never** returned on public workshop routes and is automatically stripped from `GET /registrations/my` and blanked in `GET /registrations/:id/ticket` for `Cancelled` registrations.
- **Role-Based UI Routing:**
  - `apps/web` handles `Visitor` and `Student` flows (plus public certificate verification at `/verify-certificate/{certificateId}`).
  - `apps/admin` handles `Trainer`, `Coordinator`, and `Administrator` flows.
- **File Uploads (`POST /workshops/:id/image`):** Send `FormData` with field name `image` (JPEG/PNG/WebP, max 5MB). Do not manually set `Content-Type`.
- **File Downloads:**
  - CSV exports (`GET /registrations/export`, `GET /reports/*?format=csv`) return `text/csv`.
  - Certificate PDFs (`GET /certificates/:id/download`) return `application/pdf` (blocked with `403 CERTIFICATE_REVOKED` when revoked).
- **Testing in Swagger UI:** Open `http://localhost:5000/api-docs`, run `POST /auth/login`, copy `data.csrfToken`, click **Authorize**, paste into `csrfToken`, and execute protected requests directly.
