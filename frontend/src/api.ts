import axios, { isAxiosError } from 'axios';
import { appConfig } from './config';

const api = axios.create();

api.interceptors.request.use((request) => {
  request.baseURL = appConfig.API_BASE_URL || '';
  const token = localStorage.getItem('token');
  if (token) {
    request.headers.Authorization = `Bearer ${token}`;
  }
  return request;
});

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (isAxiosError(error) && error.response?.status === 401) {
      const isLoginRequest = error.config?.url?.includes('auth/token');
      if (!isLoginRequest) {
        localStorage.removeItem('token');
        localStorage.removeItem('account');
        window.location.href = '/';
      }
    }
    return Promise.reject(error);
  },
);

export function errorDetail(error: unknown, fallback = 'Request failed'): string {
  const data: unknown = isAxiosError(error) ? error.response?.data : undefined;
  if (typeof data === 'string' && data) return data;
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>;
    if (typeof record.detail === 'string' && record.detail) return record.detail;
    if (Array.isArray(record.message)) return record.message.join(', ');
    if (typeof record.message === 'string' && record.message) return record.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function errorStatus(error: unknown): number | undefined {
  return isAxiosError(error) ? error.response?.status : undefined;
}

export default api;
