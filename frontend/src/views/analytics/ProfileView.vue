<script setup lang="ts">
import { computed, ref } from 'vue';
import { useIdentityStore } from '@/stores/identity';
import { useCrosswalkStore } from '@/stores/crosswalk';

const identityStore = useIdentityStore();
const crosswalkStore = useCrosswalkStore();

const player = computed(() => identityStore.player);
const isAuthenticated = computed(() => identityStore.isAuthenticated);
const isStaff = computed(() => Boolean(player.value?.is_staff));

const roleLabel = computed(() => {
  if (!player.value || player.value.is_guest || !isAuthenticated.value) {
    return 'Guest';
  }
  return player.value.is_staff ? 'Teacher' : 'Student';
});

const copiedId = ref(false);

async function copyPlayerId(): Promise<void> {
  if (!player.value?.id) return;
  try {
    await navigator.clipboard.writeText(player.value.id);
    copiedId.value = true;
    setTimeout(() => {
      copiedId.value = false;
    }, 1800);
  } catch {
    // ignore clipboard errors
  }
}
</script>

<template>
  <main class="pm-shell narrow">
    <header class="view-header">
      <h1>Profile</h1>
    </header>

    <section v-if="player" class="pm-card section-card">
      <h2>Identity</h2>
      <dl class="info-grid">
        <div>
          <dt>Pseudonym</dt>
          <dd><strong>{{ player.pseudonym }}</strong></dd>
        </div>
        <div>
          <dt>Role</dt>
          <dd>{{ roleLabel }}</dd>
        </div>
        <div class="full-span">
          <dt>Player ID</dt>
          <dd class="id-row">
            <code>{{ player.id }}</code>
            <button type="button" class="pm-btn small" @click="copyPlayerId">
              {{ copiedId ? 'Copied' : 'Copy' }}
            </button>
          </dd>
        </div>
      </dl>
    </section>

    <section v-if="isStaff" class="pm-card section-card">
      <h2>Local Roster Crosswalk</h2>
      <p class="pm-muted">
        <strong>{{ crosswalkStore.loadedCount }}</strong> student mapping{{
          crosswalkStore.loadedCount === 1 ? '' : 's'
        }} stored in this browser's <code>localStorage</code>.
      </p>
      <div class="action-row">
        <RouterLink :to="{ name: 'sections' }" class="pm-btn small">
          Manage Sections
        </RouterLink>
        <RouterLink :to="{ name: 'assignments' }" class="pm-btn small">
          Manage Assignments
        </RouterLink>
      </div>
    </section>

    <section v-else class="pm-card section-card">
      <h2>Quick Links</h2>
      <p class="pm-muted">
        Your scores and attempts are tracked under your pseudonym only—no plaintext email or name is stored with your results.
      </p>
      <div class="action-row">
        <RouterLink
          v-if="isAuthenticated"
          :to="{ name: 'student-assignments' }"
          class="pm-btn small primary"
        >
          My Assignments
        </RouterLink>
        <RouterLink :to="{ name: 'assessments' }" class="pm-btn small">
          Assessments
        </RouterLink>
        <RouterLink :to="{ name: 'practice' }" class="pm-btn small">
          Practice
        </RouterLink>
      </div>
    </section>

    <section v-if="isAuthenticated" class="pm-card section-card">
      <h2>Account Settings</h2>
      <div class="action-row">
        <RouterLink :to="{ name: 'change-password' }" class="pm-btn small">
          Change Password
        </RouterLink>
        <RouterLink :to="{ name: 'delete-account' }" class="pm-btn small danger-link">
          Delete Account
        </RouterLink>
      </div>
    </section>
  </main>
</template>

<style scoped>
.view-header {
  margin-bottom: 1.25rem;
}

.view-header h1 {
  margin: 0;
  font-size: 1.5rem;
}

.section-card + .section-card {
  margin-top: 1rem;
}

.section-card h2 {
  margin: 0 0 0.75rem;
  font-size: 1.05rem;
}

.info-grid {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 0.9rem 1.25rem;
}

.info-grid dt {
  font-size: 0.8rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  opacity: 0.65;
  margin-bottom: 0.2rem;
}

.info-grid dd {
  margin: 0;
}

.full-span {
  grid-column: 1 / -1;
}

.id-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.action-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
  margin-top: 0.75rem;
}

.danger-link {
  border-color: var(--pm-danger, #ff5252);
  color: var(--pm-danger, #ff8a80);
}

a.pm-btn {
  text-decoration: none;
  display: inline-block;
}
</style>
