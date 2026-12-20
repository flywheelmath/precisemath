<script setup lang="ts">
import { useRouter } from 'vue-router';
import { useIdentityStore } from '@/stores/identity';
import PseudonymDisplay from '@/components/auth/PseudonymDisplay.vue';
import LogOutButton from '@/components/auth/LogOutButton.vue';

const identityStore = useIdentityStore();
const router = useRouter();
</script>

<template>
  <main class="placeholder-page">
    <header class="page-header">
      <button type="button" class="back-link" @click="router.push('/')">Home</button>
      <LogOutButton v-if="identityStore.isAuthenticated" />
    </header>

    <section class="placeholder-card">
      <h1>Profile</h1>
      <div class="identity-summary">
        <PseudonymDisplay v-if="identityStore.player" />
      </div>

      <p class="muted">Performance history and analytics render here.</p>

      <div v-if="identityStore.isAuthenticated" class="account-links">
        <router-link to="/change-password">Change Password</router-link>
        <router-link to="/delete-account" class="danger-link">Delete Account</router-link>
      </div>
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
  margin: 0 0 0.75rem;
}

.identity-summary {
  margin-bottom: 1rem;
  font-size: 1.1rem;
}

.muted {
  opacity: 0.8;
}

.account-links {
  display: flex;
  gap: 1.5rem;
  margin-top: 1.5rem;
  padding-top: 1rem;
  border-top: 1px solid var(--color-border, #e5e7eb);
}

.danger-link {
  color: #b91c1c;
}
</style>
