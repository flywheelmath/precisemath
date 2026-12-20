<script setup lang="ts">
import { RouterView } from 'vue-router';
import { useIdentityStore } from '@/stores/identity';

const identityStore = useIdentityStore();
</script>

<template>
  <div v-if="!identityStore.isInitialized" class="boot-screen">
    <p>Loading...</p>
  </div>
  <RouterView v-else />
</template>

<style scoped>
.boot-screen {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
}
</style>
