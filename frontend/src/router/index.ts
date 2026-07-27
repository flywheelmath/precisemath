import { createRouter, createWebHistory } from 'vue-router';
import type { RouteRecordRaw } from 'vue-router';
import { usePlayerStore } from '@/stores/player';

const routes: RouteRecordRaw[] = [
    {
        path: '/',
        component: () => import('@/views/DashboardView.vue'),
        meta: { requiresPlayer: true },
    },
    {
        path: '/signin',
        name: 'signin',
        component: () => import('@/views/auth/SignInView.vue'),
        meta: { requiresGuest: true },
    },
    {
        path: '/password-reset',
        name: 'password-reset',
        component: () => import('@/views/auth/ChangePasswordView.vue'),
        meta: { requiresAuth: true },
    },
    {
        path: '/delete',
        name: 'delete',
        component: () => import('@/views/auth/DeleteAccountView.vue'),
        meta: { requiresAuth: true },
    },
    { 
        path: '/skill-selector',
        name: 'skill-selector',
        component: () => import('@/views/engine/SkillSelectorView.vue'),
    },
    {
        path: '/session',
        name: 'session',
        component: () => import('@/views/engine/SessionView.vue'),
        meta: { requiresPlayer: true },
    },
    {
        path: '/session/:categorySlug/:skillSlug',
        name: 'session-arena',
        component: () => import('@/views/engine/SessionView.vue'),
        props: true,
        meta: { requiresPlayer: true },
    },
    {
        path: '/dashboard',
        name: 'performance-dashboard',
//        component: () => import('@/features/analytics/views/DashboardView.vue'),
        meta: { requiresPlayer: true },
    },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

router.beforeEach((to, from, next) => {
    const playerStore = usePlayerStore();

    if (to.meta.requiresAuth && !playerStore.isAuthenticated) return next({ name: 'login' });

    if (to.meta.requiresGuest && playerStore.isAuthenticated) return next({ name: 'performance-dashboard' });

    next();
})

export default router
