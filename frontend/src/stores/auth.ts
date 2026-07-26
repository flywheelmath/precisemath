// src/stores/auth.ts

import { defineStore } from 'pinia';
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { authService } from '@/services/authService';
import type { LoginResponse } from '@/services/authService';

export const useAuthStore = defineStore('auth', () => {
    const router = useRouter();

    const userToken = ref<string | null>(localStorage.getItem('auth_token'));
    const isLoading = ref(false);
    const error = ref<string | null>(null);

    const requiresGoogleLink = ref(false);
    const requiresConfirmation = ref(false);
    const pendingLinkToken = ref<string | null>(null);

    let successCallback: (response: LoginResponse, identifier?: string) => void = () => {};

    function setUserToken(token: string) {
        userToken.value = token;
        localStorage.setItem('auth_token', token);
    };

    function onAuthSuccess(callback: typeof successCallback) {
        successCallback = callback;
    };

    function clearUserToken() {
        userToken.value = null;
        localStorage.removeItem('auth_token');
    };

    function clearError() {
        error.value = null;
        requiresGoogleLink.value = false;
        pendingLinkToken.value = null;
    };

    async function signInWithCredentials(identifierStr: string, passwordStr: string) {
        if (!identifierStr || !passwordStr) return;
        isLoading.value = true;
        clearError();

        try {
            if (requiresConfirmation.value) {
                const response = await authService.signupWithCredentials(identifierStr, passwordStr);
                setUserToken(response.token || response.uuid);
                if (successCallback) {
                    successCallback(response, identifierStr);
                }
                resetAuthState();
                await router.push('/');
                return response;
            }
            else {
                const response = await authService.loginWithCredentials(identifierStr, passwordStr);
                setUserToken(response.token || response.uuid);
                if (successCallback) {
                    successCallback(response, identifierStr);
                }
                resetAuthState();
                await router.push('/');
                return response;
            }
        }
        catch (err: any) {
            if (err.response?.status === 404) {
                requiresConfirmation.value = true;
                error.value = "We don't have an account for this username/email. Submit your password again to confirm account creation.";
            }
            else if (err.response?.status === 409) {
                requiresGoogleLink.value = true;
                pendingLinkToken.value = err.response.data.link_token;
                error.value = "This account uses Google Sign-In. Re-type your password below, then click 'Sign in with Google'.";
            }
            else {
                error.value = err.response?.data?.error || 'Authentication failed.';
                throw err;
            }
        }
        finally {
            isLoading.value = false;
        }
    }

    async function signInWithGoogle(idToken: string) {
        isLoading.value = true;
        error.value = null;

        try {
            const response = await authService.signInWithGoogle(idToken, pendingLinkToken.value);
            setUserToken(response.token || response.uuid);
            if (successCallback) {
                successCallback(response);
            }
            requiresGoogleLink.value = false;
            pendingLinkToken.value = null;
            resetAuthState();
            await router.push('/');
            return response;
        }
        catch (err: any) {
            error.value = err.response?.data?.error || 'Google sign-in failed.';
            console.error('Google Auth error:', err);
            throw err;
        }
        finally {
            isLoading.value = false;
        }
    }

    async function logout() {
        isLoading.value = true;
        try {
            await authService.logout();
            resetAuthState();
            await router.push('/signin');
        }
        catch (err: any) {
            console.error('Logout failed:', err);
        }
        finally {
            isLoading.value = false;
            clearUserToken();
            router.push({ name: 'signin' });
        }
    }

    async function deleteAccount() {
        if (!confirm('Are you absolutely sure you want to delete your account? This action cannot be undone.')) {
            return;
        }
        isLoading.value = true;
        try {
            await authService.deleteAccount();
            clearUserToken();
            resetAuthState();
            await router.push('/signin');
        }
        catch (err: any) {
            error.value = err.response?.data?.error || 'Failed to delete account.';
            console.error('Account deletion failed:', err);
        }
        finally {
            isLoading.value = false;
        }
    }

    function resetAuthState() {
        error.value = null;
        requiresGoogleLink.value = false;
        requiresConfirmation.value = false;
        pendingLinkToken.value = null;
        isLoading.value = false;
    }

    return {
        userToken,
        clearUserToken,

        isLoading,
        error,
        requiresGoogleLink,
        requiresConfirmation,

        clearError,
        onAuthSuccess,
        resetAuthState,
        signInWithCredentials,
        signInWithGoogle,
        logout,
        deleteAccount,
    }
});
