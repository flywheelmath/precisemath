<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { listAssessments, type AssessmentSummaryDTO } from '@/services/engineApi';
import { localizeContent } from '@/utils/localizeContent';
import type { SupportedLocale } from '@/i18n';
import { useIdentityStore } from '@/stores/identity';
import AssignAssessmentModal from '@/components/assessments/AssignAssessmentModal.vue';

const identityStore = useIdentityStore();
const isAuthenticated = computed(() => identityStore.isAuthenticated);
const isAdmin = computed(() => Boolean(identityStore.player?.is_staff));

const { locale, t } = useI18n();
const currentLocale = computed<SupportedLocale>(() => (locale.value === 'es' ? 'es' : 'en'));

const assessments = ref<AssessmentSummaryDTO[]>([]);
const isLoading = ref(true);
const errorMessage = ref<string | null>(null);

// Student filter toggles
const showAssigned = ref(true);
const showPublicStudent = ref(true);

// Staff filter toggles
const showPublicStaff = ref(true);
const showPrivateStaff = ref(true);

const filteredAssessments = computed(() => {
  return assessments.value.filter((item) => {
    if (!isAuthenticated.value) {
      return Boolean(item.is_public);
    }
    if (isAdmin.value) {
      if (item.is_public && showPublicStaff.value) return true;
      if (!item.is_public && showPrivateStaff.value) return true;
      return false;
    }
    // Authenticated student
    if (item.is_assigned && showAssigned.value) return true;
    if (item.is_public && showPublicStudent.value) return true;
    return false;
  });
});

async function loadAssessments(): Promise<void> {
  isLoading.value = true;
  errorMessage.value = null;
  try {
    assessments.value = await listAssessments();
  } catch (err: any) {
    errorMessage.value = err?.response?.data?.detail ?? 'Could not load assessments.';
  } finally {
    isLoading.value = false;
  }
}

const assignModal = ref<{ open: boolean; id: string; title: string }>({
  open: false,
  id: '',
  title: '',
});

function openAssignModal(assessment: AssessmentSummaryDTO): void {
  assignModal.value = {
    open: true,
    id: assessment.id,
    title: localizeContent(assessment.title, currentLocale.value),
  };
}

function closeAssignModal(): void {
  assignModal.value.open = false;
}

onMounted(() => {
  void loadAssessments();
});
</script>

<template>
  <main class="pm-shell narrow">
    <header class="view-header">
      <h1>{{ t('nav.assessments') }}</h1>

      <div v-if="isAdmin" class="header-actions">
        <RouterLink :to="{ name: 'assessment-builder' }" class="pm-btn primary small">
          + New Assessment
        </RouterLink>
      </div>
    </header>

    <div v-if="isAuthenticated && !isLoading && !errorMessage" class="filter-bar">
      <template v-if="isAdmin">
        <label class="filter-toggle">
          <input v-model="showPublicStaff" type="checkbox" />
          <span>Public</span>
        </label>
        <label class="filter-toggle">
          <input v-model="showPrivateStaff" type="checkbox" />
          <span>Private</span>
        </label>
      </template>
      <template v-else>
        <label class="filter-toggle">
          <input v-model="showAssigned" type="checkbox" />
          <span>Assigned to me</span>
        </label>
        <label class="filter-toggle">
          <input v-model="showPublicStudent" type="checkbox" />
          <span>Public practice</span>
        </label>
      </template>
    </div>

    <div v-if="isLoading" class="pm-banner">
      {{ t('common.loading') }}
    </div>

    <div v-else-if="errorMessage" class="pm-banner error">
      <p>{{ errorMessage }}</p>
      <button type="button" class="pm-btn small" @click="loadAssessments">
        {{ t('common.retry') }}
      </button>
    </div>

    <div v-else-if="filteredAssessments.length === 0" class="pm-banner empty-banner">
      <p>
        {{
          assessments.length === 0
            ? 'No assessments available yet.'
            : 'No assessments match the selected filters.'
        }}
      </p>
      <RouterLink
        v-if="isAdmin && assessments.length === 0"
        :to="{ name: 'assessment-builder' }"
        class="pm-btn primary small"
      >
        Create your first assessment
      </RouterLink>
    </div>

    <ul v-else class="assessment-list">
      <li v-for="item in filteredAssessments" :key="item.id" class="pm-card assessment-card">
        <div class="assessment-meta">
          <h2 class="assessment-title">
            {{ localizeContent(item.title, currentLocale) }}
          </h2>
          <p class="pm-muted assessment-details">
            <span>{{ item.item_count }} items</span>
            <span v-if="item.time_limit_seconds">
              · {{ Math.ceil(item.time_limit_seconds / 60) }} min
            </span>
            <span v-if="item.is_assigned" class="pm-badge mid">Assigned</span>
            <span v-if="item.is_public" class="pm-badge">Public</span>
            <span v-else-if="isAdmin" class="pm-badge">Private</span>
            <span v-if="item.force_fullscreen || item.lock_on_exit" class="pm-badge mid">
              Proctored
            </span>
          </p>
        </div>

        <div class="card-actions">
          <template v-if="isAdmin">
            <RouterLink
              :to="{ name: 'assessment-edit', params: { assessmentId: item.id } }"
              class="pm-btn small"
            >
              Edit
            </RouterLink>
            <RouterLink
              :to="{ name: 'assessment-proctor', params: { assessmentId: item.id } }"
              class="pm-btn small"
            >
              Proctor
            </RouterLink>
            <RouterLink
              :to="{ name: 'assessment-item-grader', params: { assessmentId: item.id } }"
              class="pm-btn small"
            >
              Grade
            </RouterLink>
            <RouterLink
              :to="{ name: 'assessment-analytics', params: { assessmentId: item.id } }"
              class="pm-btn small"
            >
              Analytics
            </RouterLink>
            <button
              type="button"
              class="pm-btn small"
              @click="openAssignModal(item)"
            >
              Assign
            </button>
          </template>
          <RouterLink
            :to="{ name: 'assessment-session', params: { assessmentId: item.id } }"
            class="pm-btn primary small"
          >
            {{ isAdmin ? 'Preview' : 'Start' }}
          </RouterLink>
        </div>
      </li>
    </ul>
    <AssignAssessmentModal
      :open="assignModal.open"
      :assessment-id="assignModal.id"
      :assessment-title="assignModal.title"
      @close="closeAssignModal"
    />
  </main>
</template>

<style scoped>
.view-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.view-header h1 {
  margin: 0;
  font-size: 1.5rem;
}

.filter-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 1rem;
  margin-bottom: 1rem;
}

.filter-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.9rem;
  cursor: pointer;
}

.empty-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.empty-banner p {
  margin: 0;
}

.assessment-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.assessment-card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 1rem;
}

.assessment-title {
  margin: 0 0 0.25rem;
  font-size: 1.1rem;
}

.assessment-details {
  margin: 0;
  font-size: 0.85rem;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.card-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}

a.pm-btn {
  text-decoration: none;
  display: inline-block;
}
</style>
