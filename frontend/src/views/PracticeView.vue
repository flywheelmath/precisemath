<script setup lang="ts">
import { useIdentityStore } from '@/stores/identity';
import PseudonymDisplay from '@/components/auth/PseudonymDisplay.vue';

const identityStore = useIdentityStore();
</script>

<template>
  <main class="pm-shell narrow">
    <header class="page-header">
      <div class="header-left">
        <RouterLink :to="{ name: 'home' }" class="pm-btn small">Home</RouterLink>
        <RouterLink :to="{ name: 'assessments' }" class="pm-btn small">Assessments</RouterLink>
        <RouterLink v-if="identityStore.isAuthenticated" :to="{ name: 'profile' }" class="pm-btn small">
          Profile
        </RouterLink>
      </div>
      <PseudonymDisplay v-if="identityStore.player" />
    </header>

    <section class="pm-card">
      <h1 class="page-title">Practice</h1>
      <p class="pm-muted">Practice drills will appear here.</p>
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

.page-title {
  margin: 0 0 0.5rem;
}

a.pm-btn {
  text-decoration: none;
  display: inline-block;
}
</style>
