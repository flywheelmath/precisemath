import { createApp } from 'vue';
import { createPinia } from 'pinia';
import GoogleSignInPlugin from 'vue3-google-signin';

import App from './App.vue';
import router from './router';

import { registerApiEventHandlers } from '@/services/api';
import { useAuthStore } from './stores/auth';
import { usePlayerStore } from './stores/player';

const app = createApp(App);

app.use(createPinia());
app.use(router);

import { vKatex } from '@/directives/katex';
import 'katex/dist/katex.min.css';
app.directive('katex', vKatex);


const authStore = useAuthStore();
const playerStore = usePlayerStore();

app.use(GoogleSignInPlugin, {
    clientId: import.meta.env.VITE_GOOGLE_CLIENT_ID,
})

registerApiEventHandlers({
    onAuthorizationFailure: () => {
        authStore.clearUserToken();
        playerStore.clearPlayerState();
    },
    onPlayerStateExpired: () => {
        playerStore.clearPlayerState();
    },
});

authStore.onAuthSuccess((response, username) => {
    playerStore.setPlayerState({
        id: response.uuid,
        is_guest: false,
        display_name: response.pseudonym,
        pin: response.uuid.slice(-4).toUpperCase(),
    }, false);
});

async function bootstrapApp() {
    try {
        await playerStore.fetchCurrentPlayer();
    }
    catch (error) {
        console.error("Bootstrapping player session failed:", error);
    }
    finally {
        app.mount('#app');
    }
}

bootstrapApp();
