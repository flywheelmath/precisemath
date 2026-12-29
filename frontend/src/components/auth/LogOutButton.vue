<script setup lang="ts">
import { useRouter } from 'vue-router';
import { useIdentityStore } from '@/stores/identity';

const identityStore = useIdentityStore();
const router = useRouter();

async function handleLogout() {
  await identityStore.logout();
  await router.push('/signin');
}
</script>

<template>
  <button type="button" class="pm-btn danger small" @click="handleLogout">
    Log Out
  </button>
</template>
