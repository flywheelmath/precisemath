import axios from 'axios';
import type { InternalAxiosRequestConfig, AxiosResponse } from 'axios';

export const api = axios.create({
    baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
    timeout: 10000,
    headers: {
        'Content-Type': 'application/json',
    },
    withCredentials: true,
    xsrfCookieName: 'csrftoken',
    xsrfHeaderName: 'X-CSRFToken',
});

const apiEventHandlers = {
    onAuthorizationFailure: () => {},
    onPlayerStateExpired: () => {},
};

export const registerApiEventHandlers = (handlers: Partial<typeof apiEventHandlers>) => {
    Object.assign(apiEventHandlers, handlers);
};

api.interceptors.request.use(
    (config: InternalAxiosRequestConfig) => {
        const authToken = localStorage.getItem('auth_token');
        const playerToken = localStorage.getItem('player_token');

        if (authToken) config.headers['Authorization'] = `Bearer ${authToken}`;
        if (playerToken) config.headers['X-Player-Token'] = playerToken;

        return config;
    },
    (error) => Promise.reject(error)
)

api.interceptors.response.use(
    (response: AxiosResponse) => response,
    async (error) => {
        const status = error.response?.status;
        const requestUrl = error.config?.url || '';

        if (status === 401 || status === 403) apiEventHandlers.onAuthorizationFailure();

        if (status === 404 && requestUrl.includes('/engine/player/')) apiEventHandlers.onPlayerStateExpired();

        return Promise.reject(error);
    }
);
