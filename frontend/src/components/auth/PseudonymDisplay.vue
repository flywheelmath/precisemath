<script setup lang="ts">
import { useIdentityStore } from '@/stores/identity';

const identityStore = useIdentityStore();
</script>

<template>
  <span v-if="identityStore.player" class="pseudonym-display">
    <span class="pseudonym-name">{{ identityStore.player.pseudonym }}</span>
    <span v-if="identityStore.isGuest" class="pm-muted"> (Guest)</span>
  </span>
</template>

<style scoped>
.pseudonym-display {
  font-size: 0.9rem;
}

.pseudonym-name {
  font-weight: 600;
}
</style>
