<script setup lang="ts">
import { computed, onUnmounted, watch } from 'vue';
import { useRouter } from 'vue-router';
import { usePlayerStore } from '@/stores/player';
import { useSessionStore } from '@/stores/session';

import { useInteractionConfig } from '@/composables/useInteractionConfig';
import { getLayoutComponent } from '@/lib/layouts/registry';

import FeedbackDisplay from '@/components/FeedbackDisplay.vue'; 
import SessionReportDisplay from '@/components/SessionReportDisplay.vue';

import '@/assets/auth-shared.css';

const props = defineProps({
    categorySlug: { type: String, required: true },
    skillSlug: { type: String, required: true },
});

const playerStore = usePlayerStore();
const sessionStore = useSessionStore();
const router = useRouter();

const { activeLayout: layoutName } = useInteractionConfig(
    computed(() => sessionStore.categorySlug),
    computed(() => sessionStore.skillSlug),
    computed(() => sessionStore.currentPrompt),
    computed(() => sessionStore.skillLevels),
);

const activeLayoutComponent = computed(() => {
    return getLayoutComponent(layoutName.value);
});

async function handleSubmit(playerResponse: any) {
    await sessionStore.submit(playerResponse);
};

function handleSignInRedirect() {
    router.push({ name: 'signin' });
};

watch(
    () => [playerStore.isPlayer, props.categorySlug, props.skillSlug],
    ([isPlayer, cat, skill]) => {
        if (isPlayer && cat && skill) {
            sessionStore.init(cat as string, skill as string);
        }
    },
    { immediate: true }
);

onUnmounted(() => {
    sessionStore.endSession();
});
</script>

<template>
    <div class="session-container">
        <div v-if="!playerStore.isPlayer" class="start-screen-overlay">
            <div class="modal-action-card">
                <h2>PreciseMath Session Setup</h2>
                <p class="card-description">Choose how you want to track your progress for this session:</p>
 
                <div class="stacked-button-group">
                    <button @click="playerStore.initializeGuestPlayer()" class="btn-primary">
                        Continue as Guest
                    </button>
                    <div class="or-divider"><span>or</span></div>
                    <button @click="handleSignInRedirect" class="btn-signin">
                        Sign in
                    </button>
                </div>
            </div>
        </div>

        <template v-else>
            <div v-if="!sessionStore.sessionStarted && sessionStore.finalReport">
                <SessionReportDisplay
                    :report="sessionStore.finalReport"
                    @try-agan="sessionStore.restartSession()"
                />
            </div>
    
            <div v-else-if="sessionStore.currentPrompt" class="active-session-wrapper">
                <div class="session-identity-meta">
    
                    <h3>Active session: {{ playerStore.player?.display_name }}</h3>
                    <span v-if="!playerStore.isAuthenticated" class="guest-warning-badge">
                        Playing as guest
                    </span>
                </div>
    
                <component
                    :is="activeLayoutComponent"
                    @submit="handleSubmit"
                />
    
                <FeedbackDisplay
                    v-if="sessionStore.feedbackMessage"
                    :message="sessionStore.feedbackMessage"
                    mode="overlay"
                />
            </div>
    
            <div v-else class="session-loading-slate">
                Preparing session...
            </div>
        </template>
    </div>
</template>

<style scoped>
.session-view-container {
    max-width: 1200px;
    margin: 0 auto;
    padding: 2rem 1rem;
}

.session-identity-meta {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 1.5rem;
    padding-bottom: 0.75rem;
    border-bottom: 1px solid var(--color-border, #e1e4e8);
}

.guest-warning-badge {
    font-size: 0.8rem;
    background-color: #fff5b1;
    color: #735c0f;
    padding: 0.3rem 0.6rem;
    border-radius: 4px;
    font-weight: 500;
}

.active-session-wrapper {
    position: relative;
    width: 100%;
}

.session-loading-slate {
    text-align: center;
    padding: 4rem;
    color: var(--color-text-light, #586069);
}
</style>
