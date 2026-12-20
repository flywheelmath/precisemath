<script setup lang="ts">
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { GoogleLogin } from 'vue3-google-login';
import { useIdentityStore } from '@/stores/identity';

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

const identityStore = useIdentityStore();
const router = useRouter();
const route = useRoute();

const showCredentialsForm = ref(false);
const isSignUpMode = ref(false);
const identifier = ref('');
const password = ref('');

function getRedirectPath(): string {
  const redirect = route.query.redirect;
  return typeof redirect === 'string' && redirect.startsWith('/') ? redirect : '/';
}

async function handleGoogleSuccess(response: { credential?: string }) {
  if (!response.credential) return;
  try {
    await identityStore.signInWithGoogle(response.credential);
    await router.push(getRedirectPath());
  } catch {
    // Error is populated on identityStore.error
  }
}

async function handleCredentialsSubmit() {
  if (!identifier.value.trim() || !password.value) return;
  try {
    if (isSignUpMode.value) {
      await identityStore.signupWithCredentials(identifier.value.trim(), password.value);
    } else {
      await identityStore.loginWithCredentials(identifier.value.trim(), password.value);
    }
    await router.push(getRedirectPath());
  } catch {
    // Error is populated on identityStore.error
  }
}

async function handleContinueAsGuest() {
  try {
    await identityStore.commitGuestPlayer();
    await router.push('/');
  } catch {
    // Error is populated on identityStore.error
  }
}

function toggleCredentialsForm() {
  identityStore.clearError();
  showCredentialsForm.value = !showCredentialsForm.value;
}

function toggleMode() {
  identityStore.clearError();
  isSignUpMode.value = !isSignUpMode.value;
}
</script>

<template>
  <main class="auth-page">
    <section class="auth-card">
      <h1>Sign In</h1>
      <p class="auth-subtitle">
        Signing in with Google automatically creates an account if you are new.
      </p>

      <div v-if="identityStore.error" class="auth-error" role="alert">
        {{ identityStore.error }}
      </div>

      <div class="google-wrapper">
        <GoogleLogin :client-id="googleClientId" :callback="handleGoogleSuccess" />
      </div>

      <button type="button" class="link-btn" @click="toggleCredentialsForm">
        {{ showCredentialsForm ? 'Hide username and password form' : 'Use username and password instead' }}
      </button>

      <form v-if="showCredentialsForm" class="credentials-form" @submit.prevent="handleCredentialsSubmit">
        <div class="field">
          <label for="identifier">Username or Email</label>
          <input
            id="identifier"
            v-model="identifier"
            type="text"
            autocomplete="username"
            required
          />
        </div>

        <div class="field">
          <label for="password">Password</label>
          <input
            id="password"
            v-model="password"
            type="password"
            :autocomplete="isSignUpMode ? 'new-password' : 'current-password'"
            required
          />
        </div>

        <button type="submit" class="primary-btn" :disabled="identityStore.isLoading">
          {{ identityStore.isLoading ? 'Please wait...' : (isSignUpMode ? 'Create Account' : 'Sign In') }}
        </button>

        <button type="button" class="link-btn" @click="toggleMode">
          {{ isSignUpMode ? 'Already have an account? Sign in' : 'Need an account? Create one' }}
        </button>
      </form>

      <div class="guest-section">
        <button
          type="button"
          class="secondary-btn"
          :disabled="identityStore.isLoading"
          @click="handleContinueAsGuest"
        >
          Continue as Guest
        </button>
      </div>
    </section>
  </main>
</template>
