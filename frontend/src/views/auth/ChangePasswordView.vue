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
  <main class="auth-page">
    <section class="auth-card">
      <h1>Change Password</h1>

      <div v-if="localError || identityStore.error" class="auth-error" role="alert">
        {{ localError || identityStore.error }}
      </div>
      <div v-if="successMessage" class="auth-success" role="status">
        {{ successMessage }}
      </div>

      <form class="credentials-form" @submit.prevent="handleSubmit">
        <div class="field">
          <label for="current-password">Current Password</label>
          <input
            id="current-password"
            v-model="currentPassword"
            type="password"
            autocomplete="current-password"
            required
          />
        </div>

        <div class="field">
          <label for="new-password">New Password</label>
          <input
            id="new-password"
            v-model="newPassword"
            type="password"
            autocomplete="new-password"
            required
          />
        </div>

        <div class="field">
          <label for="confirm-password">Confirm New Password</label>
          <input
            id="confirm-password"
            v-model="confirmPassword"
            type="password"
            autocomplete="new-password"
            required
          />
        </div>

        <button type="submit" class="primary-btn" :disabled="identityStore.isLoading">
          {{ identityStore.isLoading ? 'Updating...' : 'Update Password' }}
        </button>
      </form>

      <button type="button" class="link-btn" @click="router.push('/')">
        Back to Dashboard
      </button>
    </section>
  </main>
</template>
