import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { ApiErrorDetail, ApiErrorResponse } from '@/types/api';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '');
const CSRF_COOKIE_NAME = 'sw.csrf';
const CSRF_HEADER_NAME = 'x-csrf-token';
const MUTATING_METHODS = new Set(['post', 'put', 'patch', 'delete']);

// Stored strictly in memory — never in localStorage or sessionStorage.
let inMemoryCsrfToken: string | null = null;
let sessionExpiredHandler: (() => void) | null = null;

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: ApiErrorDetail[];

  constructor(message: string, statusCode = 0, code = 'NETWORK_ERROR', details?: ApiErrorDetail[]) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function setCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token;
}

export function getCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const pairs = document.cookie.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === CSRF_COOKIE_NAME) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export function getActiveCsrfToken(): string | null {
  return inMemoryCsrfToken || getCsrfCookie();
}

export function registerSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpiredHandler = handler;
}

interface RetriableConfig extends InternalAxiosRequestConfig {
  _csrfRetried?: boolean;
  _skipAuthExpired?: boolean;
}

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    Accept: 'application/json',
  },
});

export async function refreshCsrfToken(): Promise<string | null> {
  try {
    const res = await apiClient.get<{ success: true; data: { csrfToken: string } }>('/auth/csrf', {
      _skipAuthExpired: true,
    } as RetriableConfig);
    const token = res.data?.data?.csrfToken ?? null;
    setCsrfToken(token);
    return token;
  } catch {
    return null;
  }
}

apiClient.interceptors.request.use((config) => {
  const method = (config.method || 'get').toLowerCase();
  if (MUTATING_METHODS.has(method)) {
    const token = getActiveCsrfToken();
    if (token) {
      config.headers.set(CSRF_HEADER_NAME, token);
    }
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorResponse>) => {
    const originalConfig = error.config as RetriableConfig | undefined;
    const status = error.response?.status ?? 0;
    const apiError = error.response?.data?.error;

    // One-time transparent CSRF refresh if a logged-in session has a stale/missing CSRF token.
    if (
      originalConfig &&
      !originalConfig._csrfRetried &&
      status === 403 &&
      (apiError?.code === 'CSRF_MISSING' || apiError?.code === 'CSRF_INVALID') &&
      originalConfig.url !== '/auth/csrf'
    ) {
      originalConfig._csrfRetried = true;
      const freshToken = await refreshCsrfToken();
      if (freshToken) {
        originalConfig.headers.set(CSRF_HEADER_NAME, freshToken);
        return apiClient.request(originalConfig);
      }
    }

    // Notify auth context when an active session expires on a protected request.
    if (
      status === 401 &&
      originalConfig &&
      !originalConfig._skipAuthExpired &&
      originalConfig.url !== '/auth/login' &&
      originalConfig.url !== '/auth/register' &&
      originalConfig.url !== '/auth/me' &&
      originalConfig.url !== '/auth/forgot-password' &&
      originalConfig.url !== '/auth/reset-password'
    ) {
      setCsrfToken(null);
      sessionExpiredHandler?.();
    }

    return Promise.reject(toApiClientError(error));
  }
);

export function toApiClientError(err: unknown): ApiClientError {
  if (err instanceof ApiClientError) return err;
  if (axios.isAxiosError<ApiErrorResponse>(err)) {
    const status = err.response?.status ?? 0;
    const apiErr = err.response?.data?.error;
    if (apiErr) {
      return new ApiClientError(apiErr.message, status, apiErr.code, apiErr.details);
    }
    if (err.code === 'ERR_NETWORK') {
      return new ApiClientError(
        'Unable to reach the server. Please check your connection and try again.',
        0,
        'NETWORK_ERROR'
      );
    }
    return new ApiClientError(err.message || 'An unexpected error occurred.', status, 'REQUEST_FAILED');
  }
  if (err instanceof Error) {
    return new ApiClientError(err.message, 0, 'UNKNOWN_ERROR');
  }
  return new ApiClientError('An unexpected error occurred.', 0, 'UNKNOWN_ERROR');
}

export function getErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const apiErr = toApiClientError(err);
  if (apiErr.details && apiErr.details.length > 0) {
    return apiErr.details.map((d) => d.message).join(' ');
  }
  return apiErr.message || fallback;
}
