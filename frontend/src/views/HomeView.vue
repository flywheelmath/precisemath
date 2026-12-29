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
  <main class="home-page">
    <header class="home-header">
      <div class="brand">PreciseMath</div>

      <div class="identity-bar">
        <template v-if="identityStore.player">
          <PseudonymDisplay />
          <router-link v-if="identityStore.isAuthenticated" to="/profile" class="header-link">
            Profile
          </router-link>
          <LogOutButton v-if="identityStore.isAuthenticated" />
          <button v-else type="button" class="header-link" @click="router.push('/signin')">
            Sign In
          </button>
        </template>
        <template v-else>
          <button type="button" class="header-link" @click="router.push('/signin')">
            Sign In
          </button>
        </template>
        <LocaleToggle />
      </div>
    </header>

    <section class="hub-grid">
      <router-link to="/assessments" class="hub-card">
        <h2>Assessments</h2>
        <p>{{ isAdmin ? 'Take, proctor, or grade assessments' : 'Take an assessment' }}</p>
      </router-link>

      <router-link to="/practice" class="hub-card">
        <h2>Practice</h2>
        <p>Build fluency</p>
      </router-link>
    </section>
  </main>
</template>

<style scoped>
.home-page {
  max-width: 900px;
  margin: 0 auto;
  padding: 2rem 1.5rem;
}

.home-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 2.5rem;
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
  display: block;
  padding: 2rem;
  border-radius: 12px;
  border: 1px solid var(--color-border, #d1d5db);
  text-decoration: none;
  color: inherit;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.hub-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.08);
}

.hub-card h2 {
  margin: 0 0 0.5rem;
}

.hub-card p {
  margin: 0;
  opacity: 0.8;
}

.admin-card { 
  border-color: #00e5ff; 
}
</style>
