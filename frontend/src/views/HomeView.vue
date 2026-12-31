<script setup lang="ts">
import { computed } from 'vue';
import { useIdentityStore } from '@/stores/identity';
import { useCrosswalkStore } from '@/stores/crosswalk';

const identityStore = useIdentityStore();
const crosswalkStore = useCrosswalkStore();

const isAuthenticated = computed(() => identityStore.isAuthenticated);
const isStaff = computed(() => Boolean(identityStore.player?.is_staff));
const pseudonym = computed(
  () => identityStore.player?.pseudonym ?? 'Guest',
);
</script>

<template>
  <main class="pm-shell narrow">
    <header class="home-intro">
      <h1>Welcome{{ isAuthenticated ? `, ${pseudonym}` : '' }}</h1>
      <p class="pm-muted">
        <template v-if="isStaff">
          Manage zero-knowledge rosters, author items and assessments, assign work, and grade submissions.
        </template>
        <template v-else-if="isAuthenticated">
          Open your assigned work, browse public practice assessments, or build fluency in targeted sessions.
        </template>
        <template v-else>
          Try public assessments or practice sessions directly—no account required. Sign in to track assignments and progress.
        </template>
      </p>
    </header>

    <section class="hub-section">
      <h2 class="section-label">
        {{ isStaff ? 'Student Views' : 'Get Started' }}
      </h2>
      <div class="hub-grid">
        <RouterLink
          v-if="isAuthenticated && !isStaff"
          :to="{ name: 'student-assignments' }"
          class="pm-card hub-card"
        >
          <h3>My Assignments</h3>
          <p class="pm-muted">
            View open assessments assigned to your sections, check due dates, and track submitted work.
          </p>
        </RouterLink>

        <RouterLink :to="{ name: 'assessments' }" class="pm-card hub-card">
          <h3>Assessments</h3>
          <p class="pm-muted">
            {{
              isStaff
                ? 'Browse public and private assessments—edit, proctor, grade, or view analytics.'
                : isAuthenticated
                  ? 'Filter between assessments assigned to you and public practice assessments.'
                  : 'Browse and take public practice assessments.'
            }}
          </p>
        </RouterLink>

        <RouterLink :to="{ name: 'practice' }" class="pm-card hub-card">
          <h3>Practice</h3>
          <p class="pm-muted">
            Build fluency with focused, untimed problem sets.
          </p>
        </RouterLink>

        <RouterLink
          v-if="isAuthenticated && !isStaff"
          :to="{ name: 'profile' }"
          class="pm-card hub-card"
        >
          <h3>Profile</h3>
          <p class="pm-muted">
            Review your pseudonym, account settings, and past performance.
          </p>
        </RouterLink>
      </div>
    </section>

    <section v-if="isStaff" class="hub-section">
      <h2 class="section-label">Teacher Tools</h2>
      <div class="hub-grid">
        <RouterLink :to="{ name: 'sections' }" class="pm-card hub-card">
          <h3>Sections &amp; Rosters</h3>
          <p class="pm-muted">
            Create classes, hash student emails locally in your browser, and download backup crosswalk CSVs.
          </p>
          <p v-if="crosswalkStore.loadedCount === 0" class="card-note warn">
            No local roster crosswalk loaded in this browser.
          </p>
        </RouterLink>

        <RouterLink :to="{ name: 'assignments' }" class="pm-card hub-card">
          <h3>Assignments</h3>
          <p class="pm-muted">
            Assign assessments to full sections or selected students, set open/due windows, and manage status.
          </p>
        </RouterLink>

        <RouterLink :to="{ name: 'items' }" class="pm-card hub-card">
          <h3>Item Bank</h3>
          <p class="pm-muted">
            Author, tag, and manage bilingual math items and scoring configurations.
          </p>
        </RouterLink>

        <RouterLink :to="{ name: 'assessment-builder' }" class="pm-card hub-card">
          <h3>New Assessment</h3>
          <p class="pm-muted">
            Assemble items from the bank, configure time limits, and set proctoring options.
          </p>
        </RouterLink>
      </div>
    </section>
  </main>
</template>

<style scoped>
.home-intro {
  margin-bottom: 1.75rem;
}

.home-intro h1 {
  margin: 0 0 0.35rem;
  font-size: 1.65rem;
}

.home-intro p {
  margin: 0;
  max-width: 42rem;
}

.hub-section + .hub-section {
  margin-top: 2rem;
}

.section-label {
  margin: 0 0 0.75rem;
  font-size: 0.8rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  opacity: 0.7;
}

.hub-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  gap: 1rem;
}

.hub-card {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  text-decoration: none;
  color: inherit;
  transition: transform 0.15s ease, border-color 0.15s ease;
}

.hub-card:hover {
  transform: translateY(-2px);
  border-color: var(--pm-accent);
}

.hub-card h3 {
  margin: 0;
  font-size: 1.05rem;
}

.hub-card p {
  margin: 0;
  font-size: 0.9rem;
}

.card-note.warn {
  margin-top: 0.35rem;
  font-size: 0.8rem;
  font-weight: 600;
  color: #b45309;
}
</style>
