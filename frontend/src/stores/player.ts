// src/stores/player.ts

import { defineStore } from 'pinia';
import { ref, computed } from 'vue';

import { api } from '@/services/api';
import { useAuthStore } from './auth';
import type { Player } from '@/types';

export const usePlayerStore = defineStore('player', () => {
    const playerToken = ref<string | null>(localStorage.getItem('player_token'));
    const cachedPlayer = localStorage.getItem('cached_player_profile');
    const player = ref<Player | null>(cachedPlayer ? JSON.parse(cachedPlayer) : null);

    const hasPlayer = computed<boolean>(() => {
        const authStore = useAuthStore();
        return !!authStore.userToken || !!playerToken.value;
    });

    const isAuthenticated = computed<boolean>(() => {
        const authStore = useAuthStore();
        return !!authStore.userToken && !!player.value && !player.value?.is_guest;
    });

    const isPlayer = computed<boolean>(() => !!player.value);

    function setPlayerState(profile: Player, isGuest: boolean = false) {
        player.value = profile;

        if (isGuest) {
            playerToken.value = profile.id;
            localStorage.setItem('player_token', profile.id);
        }
        else {
            localStorage.setItem('cached_player_token', JSON.stringify(profile));
        }
    }

    function clearPlayerState() {
        playerToken.value = null;
        player.value = null;
        localStorage.removeItem('player_token');
        localStorage.removeItem('cached_player_profile');
    }

    async function initializeGuestPlayer() {
        try {
            const response = await api.post<Player>('/engine/player/');
            setPlayerState(response.data, true);
        }
        catch (e) {
            console.error("Failed to initialize guest profile on backend", e);
            throw e;
        }
    }

    async function fetchCurrentPlayer() {
        const authStore = useAuthStore();

        if (!playerToken.value && !authStore.userToken) {
            clearPlayerState();
            return;
        }

        if (player.value && !player.value.is_guest && authStore.userToken) return;

        try {
            const response = await api.get<Player>('/engine/player/');
            setPlayerState(response.data, response.data.is_guest);
        }
        catch (e) {
            console.error("Profile synchronization mapping failed:", e);
            clearPlayerState();
            authStore.clearUserToken();
        }
    }

    return {
        playerToken,
        player,

        hasPlayer,
        isAuthenticated,
        isPlayer,

        setPlayerState,
        clearPlayerState,

        initializeGuestPlayer,
        fetchCurrentPlayer,
    }
})
