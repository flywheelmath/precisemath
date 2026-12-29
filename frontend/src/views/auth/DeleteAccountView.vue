<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useIdentityStore } from '@/stores/identity';

const identityStore = useIdentityStore();
const router = useRouter();

const confirmChecked = ref(false);

async function handleDelete() {
  if (!confirmChecked.value) return;
  try {
    await identityStore.deleteAccount();
    await router.push('/signin');
  } catch {
    // Error is populated on identityStore.error
  }
}
</script>

<template>
  <main class="pm-shell narrow">
    <section class="pm-card auth-card danger-card">
      <h1>Delete Account</h1>
      <p class="pm-muted">
        This permanently deletes your login account.
        Your historical math progress is unlinked and anonymized so it can never be tied back to you.
      </p>

      <div v-if="identityStore.error" class="pm-banner error" role="alert">
        {{ identityStore.error }}
      </div>

      <label class="pm-check">
        <input v-model="confirmChecked" type="checkbox" />
        I understand this action cannot be undone.
      </label>

      <div class="actions">
        <button
          type="button"
          class="pm-btn danger"
          :disabled="!confirmChecked || identityStore.isLoading"
          @click="handleDelete"
        >
          {{ identityStore.isLoading ? 'Deleting...' : 'Delete My Account' }}
        </button>

        <button type="button" class="pm-btn link" @click="router.push('/')">
          Cancel
        </button>
      </div>
    </section>
  </main>
</template>

<style scoped>
.auth-card {
  max-width: 28rem;
  margin: 2rem auto 0;
}

.auth-card h1 {
  margin: 0;
}

.danger-card {
  border-color: rgba(255, 82, 82, 0.5);
}

.actions {
  display: flex;
  align-items: center;
  gap: 1rem;
}
</style>
