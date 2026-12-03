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
