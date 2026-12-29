<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { useIdentityStore } from '@/stores/identity';
import PseudonymDisplay from '@/components/auth/PseudonymDisplay.vue';
import LogOutButton from '@/components/auth/LogOutButton.vue';
import LocaleToggle from '@/components/auth/LocaleToggle.vue';

const identityStore = useIdentityStore();
const router = useRouter();

const isAdmin = computed(() => Boolean(identityStore.player?.is_staff));
</script>

<template>
  <main class="pm-shell narrow">
    <header class="home-header">
      <div class="brand">PreciseMath</div>

      <div class="identity-bar">
        <template v-if="identityStore.player">
          <PseudonymDisplay />
          <router-link v-if="identityStore.isAuthenticated" to="/profile" class="pm-btn small">
            Profile
          </router-link>
          <LogOutButton v-if="identityStore.isAuthenticated"/>
          <button v-else type="button" class="pm-btn primary small" @click="router.push('/signin')">
            Sign In
          </button>
        </template>
        <template v-else>
          <button type="button" class="pm-btn primary small" @click="router.push('/signin')">
            Sign In
          </button>
        </template>
        <LocaleToggle />
      </div>
    </header>

    <section class="hub-grid">
      <router-link to="/assessments" class="pm-card hub-card">
        <h2>Assessments</h2>
        <p class="pm-muted">{{ isAdmin ? 'Take, proctor, or grade assessments' : 'Take an assessment' }}</p>
      </router-link>

      <router-link to="/practice" class="pm-card hub-card">
        <h2>Practice</h2>
        <p class="pm-muted">Build fluency</p>
      </router-link>
    </section>
  </main>
</template>

<style scoped>
.home-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1.25rem;
}

.brand {
  font-size: 1.25rem;
  font-weight: 700;
}

.identity-bar {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.hub-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 1.5rem;
}

.hub-card {
  text-decoration: none;
  color: inherit;
  transition: transform 0.15s ease, border-color 0.15s ease;
}

.hub-card:hover {
  transform: translateY(-2px);
  border-color: var(--pm-accent);
}

.hub-card h2 {
  margin: 0;
}

a.pm-btn {
  text-decoration: none;
  display: inline-block;
}
</style>
