import { apiClient, getErrorMessage, setCsrfToken } from '@/services/apiClient';

export const api = apiClient;
export const getApiErrorMessage = getErrorMessage;
export { setCsrfToken };
