import axios from 'axios';
import { API_BASE_URL, AUTH_TOKEN_KEY } from '@/lib/constants';
import { BUILD_ID } from '@/lib/buildVersion';

const basePath = import.meta.env.BASE_URL.replace(/\/+$/, '');

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    // Tells the server this is a build that keeps itself up to date (see server/src/app.ts)
    'X-Client-Build': BUILD_ID,
  },
});

apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem(AUTH_TOKEN_KEY);
      const loginPath = `${basePath}/login`;
      if (window.location.pathname !== loginPath) {
        window.location.href = loginPath;
      }
    }
    return Promise.reject(error);
  }
);

export default apiClient;
