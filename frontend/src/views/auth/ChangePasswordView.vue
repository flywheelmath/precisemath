<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useIdentityStore } from '@/stores/identity';

const identityStore = useIdentityStore();
const router = useRouter();

const currentPassword = ref('');
const newPassword = ref('');
const confirmPassword = ref('');
const localError = ref<string | null>(null);
const successMessage = ref<string | null>(null);

async function handleSubmit() {
  localError.value = null;
  successMessage.value = null;
  identityStore.clearError();

  if (newPassword.value !== confirmPassword.value) {
    localError.value = 'New passwords do not match.';
    return;
  }

  try {
    await identityStore.changePassword(currentPassword.value, newPassword.value);
    successMessage.value = 'Password updated successfully.';
    currentPassword.value = '';
    newPassword.value = '';
    confirmPassword.value = '';
  } catch {
    // Error is populated on identityStore.error
  }
}
</script>

<template>
  <main class="pm-shell narrow">
    <section class="pm-card auth-card">
      <h1>Change Password</h1>

      <div v-if="localError || identityStore.error" class="pm-banner error" role="alert">
        {{ localError || identityStore.error }}
      </div>
      <div v-if="successMessage" class="pm-msg ok" role="status">
        {{ successMessage }}
      </div>

      <form class="credentials-form" @submit.prevent="handleSubmit">
        <input
          type="text"
          name="username"
          :value="identityStore.player?.pseudonym ?? ''"
          autocomplete="username"
          readonly
          tabindex="-1"
          aria-hidden="true"
          class="sr-only"
        />

        <div class="pm-field">
          <label for="current-password">Current Password</label>
          <input
            id="current-password"
            v-model="currentPassword"
            type="password"
            autocomplete="current-password"
            required
          />
        </div>

        <div class="pm-field">
          <label for="new-password">New Password</label>
          <input
            id="new-password"
            v-model="newPassword"
            type="password"
            autocomplete="new-password"
            required
          />
        </div>

        <div class="pm-field">
          <label for="confirm-password">Confirm New Password</label>
          <input
            id="confirm-password"
            v-model="confirmPassword"
            type="password"
            autocomplete="new-password"
            required
          />
        </div>

        <button type="submit" class="pm-btn primary" :disabled="identityStore.isLoading">
          {{ identityStore.isLoading ? 'Updating...' : 'Update Password' }}
        </button>
      </form>

      <button type="button" class="pm-btn link" @click="router.push('/')">
        Back to Dashboard
      </button>
    </section>
  </main>
</template>

<style scoped>
.auth-card {
  max-width: 26rem;
  margin: 2rem auto 0;
}

.auth-card h1 {
  margin: 0;
}

.credentials-form {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
</style>
