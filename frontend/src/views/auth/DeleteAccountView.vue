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
  <main class="auth-page">
    <section class="auth-card danger-card">
      <h1>Delete Account</h1>
      <p class="auth-subtitle">
        This permanently deletes your login account.
        Your historical math progress is unlinked and anonymized so it can never be tied back to you.
      </p>

      <div v-if="identityStore.error" class="auth-error" role="alert">
        {{ identityStore.error }}
      </div>

      <label class="confirm-checkbox">
        <input v-model="confirmChecked" type="checkbox" />
        I understand this action cannot be undone.
      </label>

      <div class="actions">
        <button
          type="button"
          class="danger-btn"
          :disabled="!confirmChecked || identityStore.isLoading"
          @click="handleDelete"
        >
          {{ identityStore.isLoading ? 'Deleting...' : 'Delete My Account' }}
        </button>

        <button type="button" class="link-btn" @click="router.push('/')">
          Cancel
        </button>
      </div>
    </section>
  </main>
</template>
