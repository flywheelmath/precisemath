import axios from 'axios';
import type { InternalAxiosRequestConfig, AxiosResponse } from 'axios';

export const api = axios.create({
    baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
    timeout: 10000,
    withCredentials: true,
    xsrfCookieName: 'csrftoken',
    xsrfHeaderName: 'X-CSRFToken',
    headers: {
        'Content-Type': 'application/json',
    },
});

api.interceptors.request.use(
    (config: InternalAxiosRequestConfig) => {
        const guestToken = localStorage.getItem('guest_token');

        if (guestToken) {
            config.headers['X-Guest-Token'] = guestToken
        }
        return config;
    },
    (error) => Promise.reject(error)
)

export default api;
