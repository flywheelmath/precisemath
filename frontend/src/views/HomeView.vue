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
          <router-link v-if="identityStore.isAuthenticated" :to="{ name: 'profile' }" class="pm-btn small">
            Profile
          </router-link>
          <LogOutButton v-if="identityStore.isAuthenticated" />
          <button v-else type="button" class="pm-btn primary small" @click="router.push({ name: 'signin' })">
            Sign In
          </button>
        </template>
        <template v-else>
          <button type="button" class="pm-btn primary small" @click="router.push({ name: 'signin' })">
            Sign In
          </button>
        </template>
        <LocaleToggle />
      </div>
    </header>

    <section class="hub-grid">
      <router-link :to="{ name: 'assessments' }" class="pm-card hub-card">
        <h2>Assessments</h2>
        <p class="pm-muted">
          {{ isAdmin ? 'Take, proctor, grade, or view analytics' : 'Take an assessment' }}
        </p>
      </router-link>

      <router-link :to="{ name: 'practice' }" class="pm-card hub-card">
        <h2>Practice</h2>
        <p class="pm-muted">Build fluency</p>
      </router-link>
    </section>

    <section v-if="isAdmin" class="teacher-hub">
      <h3 class="section-label">Teacher Tools</h3>
      <div class="hub-grid">
        <router-link :to="{ name: 'assessment-builder' }" class="pm-card hub-card">
          <h2>New Assessment</h2>
          <p class="pm-muted">Assemble items and settings</p>
        </router-link>

        <router-link :to="{ name: 'items' }" class="pm-card hub-card">
          <h2>Item Bank</h2>
          <p class="pm-muted">Author and manage items</p>
        </router-link>
      </div>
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
  gap: 0.75rem;
}

.hub-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 1.25rem;
}

.teacher-hub {
  margin-top: 1.75rem;
}

.section-label {
  margin: 0 0 0.75rem;
  font-size: 0.85rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  opacity: 0.75;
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
