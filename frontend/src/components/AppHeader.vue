<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useIdentityStore } from '@/stores/identity';
import { useCrosswalkStore } from '@/stores/crosswalk';

const route = useRoute();
const router = useRouter();
const identity = useIdentityStore();
const crosswalkStore = useCrosswalkStore();

type AppRole = 'admin' | 'teacher' | 'student' | 'guest';

const maxRole = computed<AppRole>(() => {
  const p = identity.player;
  if (!p || p.is_guest || !identity.isAuthenticated) return 'guest';
  if (p.is_superuser) return 'admin';
  if (p.is_staff) return 'teacher';
  return 'student';
});

const isTeacherOrAdmin = computed(
  () => maxRole.value === 'admin' || maxRole.value === 'teacher',
);

const pseudonym = computed(
  () => identity.player?.pseudonym ?? 'Guest',
);

const assignmentsRoute = computed(() =>
  isTeacherOrAdmin.value
    ? { name: 'assignments' }
    : { name: 'student-assignments' },
);

async function handleSignOut(): Promise<void> {
  await identity.logout();
  router.push({ name: 'home' });
}
</script>

<template>
  <header v-if="!route.meta.hideNav" class="pm-header">
    <!-- Row 1: Identity & Global -->
    <div class="pm-header-row top-row">
      <div class="pm-header-left">
        <RouterLink :to="{ name: 'home' }" class="pm-brand">
          PreciseMath
        </RouterLink>
        <RouterLink :to="{ name: 'home' }" class="pm-nav-link">
          Home
        </RouterLink>
      </div>

      <div class="pm-header-right">
        <span class="pm-identity">
          {{ pseudonym }} <span class="pm-role">({{ maxRole }})</span>
        </span>

        <RouterLink
          v-if="identity.isAuthenticated"
          :to="{ name: 'profile' }"
          class="pm-nav-link"
        >
          Profile
        </RouterLink>

        <button
          v-if="identity.isAuthenticated"
          type="button"
          class="pm-btn small"
          @click="handleSignOut"
        >
          Log out
        </button>
        <RouterLink
          v-else
          :to="{ name: 'signin' }"
          class="pm-btn small primary"
        >
          Sign in
        </RouterLink>
      </div>
    </div>

    <!-- Row 2: Domain Navigation -->
    <nav class="pm-header-row domain-row" aria-label="Main navigation">
      <RouterLink :to="{ name: 'assessments' }" class="pm-nav-link">
        Assessments
      </RouterLink>
      <RouterLink
        v-if="isTeacherOrAdmin"
        :to="{ name: 'items' }"
        class="pm-nav-link"
      >
        Item Bank
      </RouterLink>
      <RouterLink
        v-if="isTeacherOrAdmin"
        :to="{ name: 'sections' }"
        class="pm-nav-link"
      >
        Sections
        <span
          v-if="crosswalkStore.loadedCount === 0"
          class="pm-dot-warn"
          title="No local roster crosswalk loaded in this browser"
        />
      </RouterLink>
      <RouterLink :to="assignmentsRoute" class="pm-nav-link">
        Assignments
      </RouterLink>
    </nav>
  </header>
</template>

<style scoped>
.pm-header {
  background: #ffffff;
  color: #111827;
  border-bottom: 1px solid #d1d5db;
  color-scheme: light;
}

.pm-header-row {
  max-width: 72rem;
  margin: 0 auto;
  padding: 0.5rem 1.25rem;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 1rem;
}

.top-row {
  justify-content: space-between;
  border-bottom: 1px solid #f3f4f6;
}

.pm-header-left,
.pm-header-right {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.pm-brand {
  font-weight: 700;
  font-size: 1.05rem;
  text-decoration: none;
  color: #111827;
}

.pm-identity {
  font-size: 0.9rem;
  color: #374151;
}

.pm-role {
  color: #6b7280;
  text-transform: capitalize;
}

.domain-row {
  gap: 1.25rem;
  font-size: 0.92rem;
}

.pm-nav-link {
  text-decoration: none;
  color: #374151;
  padding: 0.25rem 0;
  border-bottom: 2px solid transparent;
}

.pm-nav-link:hover {
  color: #111827;
}

.pm-nav-link.router-link-active {
  color: #111827;
  font-weight: 600;
  border-bottom-color: #111827;
}

.pm-dot-warn {
  display: inline-block;
  width: 0.45rem;
  height: 0.45rem;
  margin-left: 0.3rem;
  border-radius: 999px;
  background: #d97706;
  vertical-align: middle;
}
</style>
