import { ref, computed } from 'vue';
import { defineStore } from 'pinia';
import api from '@/services/api';

export interface PlayerProfile {
  id: string;
  pseudonym: string;
  is_guest: boolean;
  is_staff?: boolean;
  is_superuser?: boolean;
};

export const useIdentityStore = defineStore('identity', () => {
  const player = ref<PlayerProfile | null>(null);
  const guestToken = ref<string | null>(localStorage.getItem('guest_token'));
  const isInitialized = ref(false);
  const isLoading = ref(false);
  const error = ref<string | null>(null);

  const isPlayer = computed(() => player.value !== null);
  const isAuthenticated = computed(() => player.value !== null && !player.value.is_guest);
  const isGuest = computed(() => player.value !== null && player.value.is_guest);

  function clearError() {
    error.value = null;
  }

  function clearGuestToken() {
    guestToken.value = null;
    localStorage.removeItem('guest_token');
  }

  function clearIdentity() {
    player.value = null;
    clearGuestToken();
    clearError();
  }

  async function fetchCurrentPlayer(): Promise<PlayerProfile | null> {
    try {
      const { data } = await api.get<PlayerProfile>('/engine/player/');
      player.value = data;

      if (data.is_guest) {
        guestToken.value = data.id;
        localStorage.setItem('guest_token', data.id);
      }
      else {
        clearGuestToken();
      }
      return data;
    }
    catch {
      clearIdentity();
      return null;
    }
  }

  let initPromise: Promise<void> | null = null;

  async function initialize() {
    if (isInitialized.value) return;
    if (initPromise) return initPromise;

    isLoading.value = true;
    initPromise = fetchCurrentPlayer()
      .then(() => undefined)
      .finally(() => {
        isInitialized.value = true;
        isLoading.value = false;
        initPromise = null;
      });

    return initPromise;
  }

  async function commitGuestPlayer(): Promise<PlayerProfile> {
    isLoading.value = true;
    clearError();
    try {
      const { data } = await api.post<PlayerProfile>('/engine/player/');
      player.value = data;
      guestToken.value = data.id;
      localStorage.setItem('guest_token', data.id);
      return data;
    }
    catch (err: any) {
      error.value = err.response?.data?.detail || 'Could not start guest session.';
      throw err;
    }
    finally {
      isLoading.value = false;
    }
  }

  async function signInWithGoogle(credential: string): Promise<PlayerProfile | null> {
    isLoading.value = true;
    clearError();
    try {
      await api.post('/auth/google/', { credential });
      return await fetchCurrentPlayer();
    }
    catch (err: any) {
      error.value = err.response?.data?.detail || 'Google sign-in failed.';
      throw err;
    }
    finally {
      isLoading.value = false;
    }
  }

  async function loginWithCredentials(identifier: string, password: string): Promise<PlayerProfile | null> {
    isLoading.value = true;
    clearError();
    try {
      await api.post('/auth/login/', { username: identifier, password });
      return await fetchCurrentPlayer();
    }
    catch (err: any) {
      error.value = err.response?.data?.detail || 'Invalid username or password.';
      throw err;
    }
    finally {
      isLoading.value = false;
    }
  }

  async function signupWithCredentials(identifier: string, password: string): Promise<PlayerProfile | null> {
    isLoading.value = true;
    clearError();
    try {
      await api.post('/auth/signup/', { username: identifier, password });
      return await fetchCurrentPlayer();
    }
    catch (err: any) {
      error.value = err.response?.data?.detail || 'Could not create account.';
      throw err;
    }
    finally {
      isLoading.value = false;
    }
  }

  async function logout() {
    try {
      await api.post('/auth/logout/');
    }
    catch (err: any) {
      console.error('Logout request failed:', err);
    }
    finally {
      clearIdentity();
    }
  }

  async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
    isLoading.value = true;
    clearError();
    try {
      await api.post('/auth/change-password/', {
        current_password: currentPassword,
        new_password: newPassword,
      });
    }
    catch (err: any) {
      error.value = err.response?.data?.detail || 'Could not change password.';
      throw err;
    }
    finally {
      isLoading.value = false;
    }
  }

  async function deleteAccount() {
    isLoading.value = true;
    clearError();
    try {
      await api.delete('/auth/delete-account/');
      clearIdentity();
    }
    catch (err: any) {
      error.value = err.response?.data?.detail || 'Could not delete account.';
      throw err;
    }
    finally {
      isLoading.value = false;
    }
  }

  return {
    player,
    guestToken,
    isInitialized,
    isLoading,
    error,
    isPlayer,
    isAuthenticated,
    isGuest,
    clearError,
    clearIdentity,
    initialize,
    fetchCurrentPlayer,
    commitGuestPlayer,
    signInWithGoogle,
    loginWithCredentials,
    signupWithCredentials,
    logout,
    changePassword,
    deleteAccount,
  }
});
