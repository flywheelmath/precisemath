<script setup lang="ts">
import { useRouter } from 'vue-router';
import { useIdentityStore } from '@/stores/identity';
import PseudonymDisplay from '@/components/auth/PseudonymDisplay.vue';

const identityStore = useIdentityStore();
const router = useRouter();
</script>

<template>
  <main class="pm-shell narrow">
    <header class="page-header">
      <button type="button" class="pm-btn" @click="router.push('/')">Home</button>
      <PseudonymDisplay v-if="identityStore.player" />
    </header>

    <section class="pm-card">
      <h1 class="page-title">Practice</h1>
      <p class="pm-muted">Practice drills will appear here</p>
    </section>
  </main>
</template>

<style scoped>
.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.75rem;
}

.page-title {
  margin: 0;
}
</style>
