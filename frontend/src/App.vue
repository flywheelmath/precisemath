<script setup lang="ts">
import { RouterView } from 'vue-router';
import AppHeader from '@/components/AppHeader.vue';
</script>

<template>
  <AppHeader />
  <RouterView />
</template>

<style scoped>
.boot-screen {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
}
</style>
