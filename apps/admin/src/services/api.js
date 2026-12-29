
import axios from 'axios';

const CSRF_COOKIE_NAME = 'sw.csrf';
const CSRF_HEADER_NAME = 'x-csrf-token';

const UNSAFE_METHODS = new Set([
  'post',
  'put',
  'patch',
  'delete',
]);

let csrfTokenCache = null;
let unauthorizedHandler = null;

export function setCsrfToken(token) {
  csrfTokenCache = token;
}

export function registerUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

function readCookie(name) {
  if (typeof document === 'undefined') return null;

  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const match = document.cookie.match(
    new RegExp(`(?:^|; )${escaped}=([^;]*)`)
  );

  return match ? decodeURIComponent(match[1]) : null;
}

export const api = axios.create({
  baseURL:
    import.meta.env.VITE_API_BASE_URL ||
    'http://localhost:5000/api/v1',
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const method = (config.method || 'get').toLowerCase();

  if (config.data instanceof FormData) {
    config.headers.delete('Content-Type');
  } else if (!config.headers.has('Content-Type')) {
    config.headers.set('Content-Type', 'application/json');
  }

  if (UNSAFE_METHODS.has(method)) {
    const token = readCookie(CSRF_COOKIE_NAME) || csrfTokenCache;

    if (token) {
      config.headers.set(CSRF_HEADER_NAME, token);
    }
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,

  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || '';

    const isAuthProbe =
      url.includes('/auth/login') ||
      url.includes('/auth/me');

    if (status === 401 && !isAuthProbe && unauthorizedHandler) {
      unauthorizedHandler();
    }

    return Promise.reject(error);
  }
);

export function getApiErrorMessage(
  err,
  fallback = 'An unexpected error occurred'
) {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data;
    const apiMessage = data?.error?.message || data?.message;
    const details = data?.error?.details;

    if (Array.isArray(details) && details.length > 0) {
      const detailText = details
        .map((d) => (d?.message ? d.message : null))
        .filter(Boolean)
        .join(' ');
      if (detailText) {
        return apiMessage ? `${apiMessage}: ${detailText}` : detailText;
      }
    }

    if (apiMessage) return apiMessage;

    if (!err.response && err.code === 'ERR_NETWORK') {
      const base =
        import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';
      return `Unable to reach backend server (${base}). Ensure the backend is running.`;
    }

    if (err.message) return err.message;
  }

  if (err instanceof Error && err.message) {
    return err.message;
  }

  return fallback;
}
