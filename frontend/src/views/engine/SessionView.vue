<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router';
import { useIdentityStore } from '@/stores/identity';
import PseudonymDisplay from '@/components/auth/PseudonymDisplay.vue';

const identityStore = useIdentityStore();
const route = useRoute();
const router = useRouter();

async function handleContinueAsGuest() {
  try {
    await identityStore.commitGuestPlayer();
  } catch {
    // Error is populated on identityStore.error
  }
}

function goToSignIn() {
  router.push({ name: 'signin', query: { redirect: route.fullPath } });
}
</script>

<template>
  <main class="placeholder-page">
    <header class="page-header">
      <button type="button" class="back-link" @click="router.push('/')">← Home</button>
      <PseudonymDisplay v-if="identityStore.player" />
    </header>

    <section v-if="!identityStore.isPlayer" class="placeholder-card">
      <h1>Start Session</h1>
      <p>Sign in to save your progress or continue as a guest.</p>

      <div v-if="identityStore.error" class="error-banner" role="alert">
        {{ identityStore.error }}
      </div>

      <div class="actions">
        <button
          type="button"
          class="primary-btn"
          :disabled="identityStore.isLoading"
          @click="handleContinueAsGuest"
        >
          {{ identityStore.isLoading ? 'Starting...' : 'Continue as Guest' }}
        </button>
        <button type="button" class="secondary-btn" @click="goToSignIn">
          Sign In
        </button>
      </div>
    </section>

    <section v-else class="placeholder-card">
      <h1>Practice Session</h1>
      <p>
        Category: <strong>{{ route.params.category }}</strong> —
        Skill: <strong>{{ route.params.skill }}</strong>
      </p>
      <p class="muted">Active problem delivery engine renders here.</p>
    </section>
  </main>
</template>

<style scoped>
.placeholder-page {
  max-width: 900px;
  margin: 0 auto;
  padding: 2rem 1.5rem;
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 2rem;
}

.back-link {
  background: none;
  border: none;
  cursor: pointer;
  font-size: 0.95rem;
  color: inherit;
  padding: 0;
}

.placeholder-card {
  padding: 2rem;
  border-radius: 12px;
  border: 1px solid var(--color-border, #d1d5db);
}

.placeholder-card h1 {
  margin: 0 0 0.5rem;
}

.actions {
  display: flex;
  gap: 1rem;
  margin-top: 1.5rem;
}

.primary-btn,
.secondary-btn {
  padding: 0.6rem 1.2rem;
  border-radius: 8px;
  cursor: pointer;
  font-weight: 600;
}

.primary-btn {
  border: none;
  background: #2563eb;
  color: #fff;
}

.secondary-btn {
  border: 1px solid var(--color-border, #d1d5db);
  background: transparent;
  color: inherit;
}

.error-banner {
  margin-top: 1rem;
  color: #b91c1c;
}

.muted {
  opacity: 0.75;
}
</style>
