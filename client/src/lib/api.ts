import axios from 'axios';
import { readBrowserStorage, removeBrowserStorage } from './browserStorage';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = readBrowserStorage('urban_sentinel_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (resp) => resp,
  (err) => {
    if (err.response?.status === 401 && !err.config?.url?.includes('/auth/login')) {
      removeBrowserStorage('urban_sentinel_token');
      window.dispatchEvent(new CustomEvent('urban-sentinel:unauthorized'));
    }
    return Promise.reject(err);
  }
);

export function formatApiError(err: unknown, fallback: string): string {
  const apiErr = (err as {
    response?: {
      data?: {
        error?: {
          message?: string;
          details?: Record<string, unknown>;
        };
      };
    };
  })?.response?.data?.error;

  const detailMessages = apiErr?.details
    ? Object.values(apiErr.details)
        .flatMap((value) => (Array.isArray(value) ? value : [value]))
        .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    : [];

  if (detailMessages.length > 0) {
    return detailMessages.join(' · ');
  }
  return apiErr?.message || fallback;
}
