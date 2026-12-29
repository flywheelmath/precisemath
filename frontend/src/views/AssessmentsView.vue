<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { listAssessments, type AssessmentSummaryDTO } from '@/services/engineApi'
import { localizeContent } from '@/utils/localizeContent'
import type { SupportedLocale } from '@/i18n'
import { useIdentityStore } from '@/stores/identity'

const identityStore = useIdentityStore()
const isAdmin = computed(() => Boolean(identityStore.player?.is_staff))

const { locale, t } = useI18n()
const currentLocale = computed<SupportedLocale>(() => (locale.value === 'es' ? 'es' : 'en'))

const assessments = ref<AssessmentSummaryDTO[]>([])
const isLoading = ref(true)
const errorMessage = ref<string | null>(null)

async function loadAssessments(): Promise<void> {
  isLoading.value = true
  errorMessage.value = null
  try {
    assessments.value = await listAssessments()
  } catch (err: any) {
    errorMessage.value = err?.response?.data?.detail ?? 'Could not load assessments.'
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  void loadAssessments()
})
</script>

<template>
  <main class="assessments-shell">
    <header class="assessments-header">
      <h1>{{ t('nav.assessments') }}</h1>
    </header>

    <div v-if="isLoading" class="state-banner">
      {{ t('common.loading') }}
    </div>

    <div v-else-if="errorMessage" class="state-banner error">
      <p>{{ errorMessage }}</p>
      <button type="button" class="action-btn" @click="loadAssessments">
        {{ t('common.retry') }}
      </button>
    </div>

    <div v-else-if="assessments.length === 0" class="state-banner">
      No assessments available yet.
    </div>

    <ul v-else class="assessment-list">
      <li v-for="item in assessments" :key="item.id" class="assessment-card">
        <div class="assessment-meta">
          <h2 class="assessment-title">
            {{ localizeContent(item.title, currentLocale) }}
          </h2>
          <p class="assessment-details">
            <span>{{ item.item_count }} items</span>
            <span v-if="item.time_limit_seconds">
              · {{ Math.ceil(item.time_limit_seconds / 60) }} min
            </span>
            <span v-if="item.force_fullscreen || item.lock_on_exit" class="badge">
              Proctored
            </span>
          </p>
        </div>

        <div class="card-actions">
          <RouterLink
            v-if="isAdmin"
            :to="{ name: 'assessment-proctor', params: { assessmentId: item.id } }"
            class="action-btn"
          >
            Proctor
          </RouterLink>
          <RouterLink
            v-if="isAdmin"
            :to="{ name: 'assessment-speed-grader', params: { assessmentId: item.id } }"
            class="action-btn"
          >
            Grade
          </RouterLink>
          <RouterLink
            :to="{ name: 'assessment-session', params: { assessmentId: item.id } }"
            class="action-btn primary"
          >
          <span v-if="isAdmin">Preview</span>
          <span v-else>Start</span>
          </RouterLink>
        </div>
      </li>
    </ul>
  </main>
</template>

<style scoped>
.assessments-shell {
  max-width: 48rem;
  margin: 0 auto;
  padding: 1.5rem 1rem 3rem;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.assessments-header h1 {
  margin: 0;
  font-size: 1.6rem;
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
  gap: 1rem;
  padding: 1.15rem 1.25rem;
  border: 1px solid rgba(0, 229, 255, 0.25);
  border-radius: 8px;
}

.assessment-title {
  margin: 0 0 0.3rem;
  font-size: 1.1rem;
}

.assessment-details {
  margin: 0;
  font-size: 0.85rem;
  opacity: 0.78;
  display: flex;
  align-items: center;
  gap: 0.45rem;
}

.badge {
  padding: 0.1rem 0.45rem;
  border: 1px solid rgba(255, 183, 77, 0.6);
  border-radius: 4px;
  font-size: 0.75rem;
  color: #ffb74d;
}

.action-btn {
  padding: 0.55rem 1.1rem;
  border: 1px solid rgba(0, 229, 255, 0.4);
  border-radius: 6px;
  background: transparent;
  color: inherit;
  text-decoration: none;
  cursor: pointer;
  white-space: nowrap;
}

.action-btn.primary {
  background: #00e5ff;
  color: #0a0f14;
  border-color: #00e5ff;
  font-weight: 600;
}

.state-banner {
  padding: 1rem;
  border-radius: 6px;
  border: 1px solid rgba(0, 229, 255, 0.3);
}

.state-banner.error {
  border-color: #ff5252;
  color: #ff8a80;
}

.card-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
</style>
