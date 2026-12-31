<script setup lang="ts">
import { useIdentityStore } from '@/stores/identity';
import PseudonymDisplay from '@/components/auth/PseudonymDisplay.vue';
import LogOutButton from '@/components/auth/LogOutButton.vue';

const identityStore = useIdentityStore();
</script>

<template>
  <main class="pm-shell narrow">
    <header class="page-header">
      <div class="header-left">
        <RouterLink :to="{ name: 'home' }" class="pm-btn small">Home</RouterLink>
        <RouterLink :to="{ name: 'assessments' }" class="pm-btn small">Assessments</RouterLink>
        <RouterLink :to="{ name: 'practice' }" class="pm-btn small">Practice</RouterLink>
      </div>
      <LogOutButton v-if="identityStore.isAuthenticated" />
    </header>

    <section class="pm-card">
      <h1>Profile</h1>
      <div class="identity-summary">
        <PseudonymDisplay v-if="identityStore.player" />
      </div>

      <p class="pm-muted">Performance history and analytics render here.</p>

      <div v-if="identityStore.isAuthenticated" class="account-links">
        <RouterLink :to="{ name: 'change-password' }" class="pm-btn small">
          Change Password
        </RouterLink>
        <RouterLink :to="{ name: 'delete-account' }" class="pm-btn small danger-link">
          Delete Account
        </RouterLink>
      </div>
    </section>
  </main>
</template>

<style scoped>
.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1.25rem;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

h1 {
  margin: 0 0 0.75rem;
}

.identity-summary {
  margin-bottom: 1rem;
  font-size: 1.1rem;
}

.account-links {
  display: flex;
  gap: 0.75rem;
  margin-top: 1.5rem;
  padding-top: 1rem;
  border-top: 1px solid var(--pm-border-subtle);
}

.danger-link {
  border-color: var(--pm-danger, #ff5252);
  color: var(--pm-danger, #ff8a80);
}

a.pm-btn {
  text-decoration: none;
  display: inline-block;
}
</style>
