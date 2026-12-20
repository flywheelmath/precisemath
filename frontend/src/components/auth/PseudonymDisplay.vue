<script setup lang="ts">
import { useIdentityStore } from '@/stores/identity';

const identityStore = useIdentityStore();
</script>

<template>
  <span v-if="identityStore.player" class="pseudonym-display">
    <span class="pseudonym-name">{{ identityStore.player.pseudonym }}</span>
    <span v-if="identityStore.isGuest" class="guest-badge"> (Guest)</span>
  </span>
</template>
