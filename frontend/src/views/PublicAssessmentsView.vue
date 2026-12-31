<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { listPublicAssessments, type AssessmentSummaryDTO } from '@/services/engineApi';
import { localizeContent } from '@/utils/localizeContent';
import type { SupportedLocale } from '@/i18n';
import { useIdentityStore } from '@/stores/identity';

const identityStore = useIdentityStore();

const { locale, t } = useI18n();
const currentLocale = computed<SupportedLocale>(() => (locale.value === 'es' ? 'es' : 'en'));

const query = ref('');
const assessments = ref<AssessmentSummaryDTO[]>([]);
const isLoading = ref(true);
const errorMessage = ref<string | null>(null);

async function loadPublicAssessments(): Promise<void> {
  isLoading.value = true;
  errorMessage.value = null;
  try {
    assessments.value = await listPublicAssessments(query.value.trim());
  } catch (err: any) {
    errorMessage.value = err?.response?.data?.detail ?? 'Could not load public assessments.';
  } finally {
    isLoading.value = false;
  }
}

onMounted(() => {
  void loadPublicAssessments();
});
</script>

<template>
  <main class="pm-shell narrow">
    <header class="view-header">
      <div class="header-left">
        <RouterLink :to="{ name: 'home' }" class="pm-btn small">Home</RouterLink>
        <h1>Public Assessments</h1>
      </div>
    </header>

      <div v-if="!identityStore.isAuthenticated" class="pm-banner signin-nudge">
        <span>Looking for assessments assigned by your teacher?</span>
        <RouterLink
          :to="{ name: 'signin', query: { redirect: '/assessments' } }"
          class="pm-btn small"
        >
          Sign in
        </RouterLink>
      </div>


    <form class="search-row" @submit.prevent="loadPublicAssessments">
      <input
        v-model="query"
        type="search"
        class="pm-input"
        placeholder="Search public assessments…"
        aria-label="Search public assessments"
      />
      <button type="submit" class="pm-btn primary small">Search</button>
      <button
        v-if="query"
        type="button"
        class="pm-btn small"
        @click="
          query = '';
          loadPublicAssessments();
        "
      >
        Clear
      </button>
    </form>

    <div v-if="isLoading" class="pm-banner">
      {{ t('common.loading') }}
    </div>

    <div v-else-if="errorMessage" class="pm-banner error">
      <p>{{ errorMessage }}</p>
      <button type="button" class="pm-btn small" @click="loadPublicAssessments">
        {{ t('common.retry') }}
      </button>
    </div>

    <div v-else-if="assessments.length === 0" class="pm-banner">
      <p class="pm-muted">
        {{
          query
            ? `No public assessments match "${query}".`
            : 'No public assessments are available yet.'
        }}
      </p>
    </div>

    <ul v-else class="assessment-list">
      <li v-for="item in assessments" :key="item.id" class="pm-card assessment-card">
        <div class="assessment-meta">
          <h2 class="assessment-title">
            {{ localizeContent(item.title, currentLocale) }}
          </h2>
          <p class="pm-muted assessment-details">
            <span>{{ item.item_count }} items</span>
            <span v-if="item.time_limit_seconds">
              · {{ Math.ceil(item.time_limit_seconds / 60) }} min
            </span>
            <span v-if="item.force_fullscreen || item.lock_on_exit" class="pm-badge mid">
              Proctored
            </span>
          </p>
        </div>

        <div class="card-actions">
          <RouterLink
            :to="{ name: 'assessment-session', params: { assessmentId: item.id } }"
            class="pm-btn primary small"
          >
            Start
          </RouterLink>
        </div>
      </li>
    </ul>
  </main>
</template>

<style scoped>
.view-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-bottom: 1.25rem;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.view-header h1 {
  margin: 0;
  font-size: 1.5rem;
}

.search-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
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
  gap: 0.45rem;
}

.card-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

a.pm-btn {
  text-decoration: none;
  display: inline-block;
}

.signin-nudge {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.75rem;
}
</style>
