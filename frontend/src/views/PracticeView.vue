<script setup lang="ts">
import { useRouter } from 'vue-router';
import { useIdentityStore } from '@/stores/identity';
import PseudonymDisplay from '@/components/auth/PseudonymDisplay.vue';

const identityStore = useIdentityStore();
const router = useRouter();
</script>

<template>
  <main class="placeholder-page">
    <header class="page-header">
      <button type="button" class="back-link" @click="router.push('/')">← Home</button>
      <PseudonymDisplay v-if="identityStore.player" />
    </header>

    <section class="placeholder-card">
      <h1>Practice</h1>
      <p>Practice drills will appear here.</p>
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

.placeholder-card p {
  margin: 0;
  opacity: 0.8;
}
</style>
