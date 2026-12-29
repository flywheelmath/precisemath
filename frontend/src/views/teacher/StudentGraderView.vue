<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  getAttemptGradeDetail,
  listAssessmentAttempts,
  saveManualGrade,
  type AttemptGradeDetailDTO,
  type AttemptGradeItemDTO,
  type ProctorAttemptDTO,
} from '@/services/engineApi'
import { localizeContent } from '@/utils/localizeContent'
import type { SupportedLocale } from '@/i18n'
import { resolveStudentName } from '@/utils/rosterCrosswalk'

const route = useRoute()
const router = useRouter()
const { locale } = useI18n()
const currentLocale = computed<SupportedLocale>(() => (locale.value === 'es' ? 'es' : 'en'))

const assessmentId = computed(() => String(route.params.assessmentId))
const attemptId = computed(() => String(route.params.attemptId))

const studentLabel = computed(() => {
  if (!detail.value) return ''
  return resolveStudentName(detail.value.player_id, detail.value.pseudonym)
})

const allAttempts = ref<ProctorAttemptDTO[]>([])
const detail = ref<AttemptGradeDetailDTO | null>(null)
const draftScores = reactive<Record<string, string>>({})
const draftFeedback = reactive<Record<string, string>>({})
const savingId = ref<string | null>(null)
const isLoading = ref(true)
const errorMessage = ref<string | null>(null)

function loadLocalCrosswalk(): Record<string, string> {
  try {
    const raw = localStorage.getItem('precisemath_roster_crosswalk')
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

const currentAttemptIdx = computed(() =>
  allAttempts.value.findIndex((a) => a.attempt_id === attemptId.value),
)

const liveTotal = computed(() => {
  if (!detail.value) return 0
  return detail.value.items.reduce((sum, item) => sum + (item.score ?? 0), 0)
})

function formatResponse(item: AttemptGradeItemDTO): string {
  if (!item.payload) return '(no response)'
  if (item.payload.type === 'mc') return String(item.payload.choice_id ?? '(none)')
  if (item.payload.type === 'sata') return (item.payload.choice_ids ?? []).join(', ') || '(none)'
  if (item.payload.type === 'numerical') return String(item.payload.value ?? '')
  if (item.payload.type === 'constructed_response') return String(item.payload.text ?? '')
  return JSON.stringify(item.payload)
}

async function loadData(): Promise<void> {
  isLoading.value = true
  errorMessage.value = null
  try {
    const [attemptsList, attemptDetail] = await Promise.all([
      listAssessmentAttempts(assessmentId.value),
      getAttemptGradeDetail(attemptId.value),
    ])
    allAttempts.value = attemptsList
    detail.value = attemptDetail

    for (const item of attemptDetail.items) {
      if (item.response_id) {
        draftScores[item.response_id] = item.score != null ? String(item.score) : ''
        draftFeedback[item.response_id] = item.feedback ?? ''
      }
    }
  } catch (err: any) {
    errorMessage.value = err?.response?.data?.detail ?? 'Could not load attempt for grading.'
  } finally {
    isLoading.value = false
  }
}

async function saveOverride(item: AttemptGradeItemDTO): Promise<void> {
  if (!item.response_id) return
  const raw = String(draftScores[item.response_id] ?? '').trim()
  const parsed = Number(raw)
  if (raw === '' || Number.isNaN(parsed) || parsed < 0 || parsed > item.max_points) {
    errorMessage.value = `Score must be between 0 and ${item.max_points}.`
    return
  }

  savingId.value = item.response_id
  errorMessage.value = null
  try {
    const res = await saveManualGrade(
      item.response_id,
      parsed,
      draftFeedback[item.response_id]?.trim() || undefined,
    )
    item.score = res.score
    item.needs_manual_grade = res.needs_manual_grade
  } catch (err: any) {
    errorMessage.value = err?.response?.data?.detail ?? 'Could not save score override.'
  } finally {
    savingId.value = null
  }
}

function goToAttempt(idx: number): void {
  const target = allAttempts.value[idx]
  if (!target) return
  void router.push({
    name: 'student-grader',
    params: { assessmentId: assessmentId.value, attemptId: target.attempt_id },
  })
}

watch(attemptId, () => {
  void loadData()
})

onMounted(() => {
  void loadData()
})
</script>

<template>
  <main class="student-grader">
    <header class="sg-header">
      <div>
        <h1>{{ studentLabel || 'Student Grading' }}</h1>
        <p v-if="detail" class="sg-total">
          Total: <strong>{{ liveTotal }}</strong> / {{ detail.total_max }}
        </p>
      </div>

      <div class="sg-nav">
        <button
          type="button"
          class="action-btn"
          :disabled="currentAttemptIdx <= 0"
          @click="goToAttempt(currentAttemptIdx - 1)"
        >
          Prev Student
        </button>
        <button
          type="button"
          class="action-btn"
          :disabled="currentAttemptIdx < 0 || currentAttemptIdx >= allAttempts.length - 1"
          @click="goToAttempt(currentAttemptIdx + 1)"
        >
          Next Student
        </button>
      </div>
    </header>

    <div v-if="isLoading" class="state-banner">Loading student attempt...</div>
    <div v-else-if="errorMessage && !detail" class="state-banner error">{{ errorMessage }}</div>

    <template v-else-if="detail">
      <p v-if="errorMessage" class="inline-error">{{ errorMessage }}</p>

      <article
        v-for="(item, idx) in detail.items"
        :key="item.item_id"
        class="item-card"
        :class="{ 'needs-grade': item.needs_manual_grade }"
      >
        <div class="item-head">
          <span>
            <strong>Q{{ idx + 1 }}</strong> · {{ item.interaction_type }}
          </span>
          <span v-if="item.needs_manual_grade" class="badge">Needs grading</span>
          <span v-else class="badge ok">Scored</span>
        </div>

        <p class="item-prompt">{{ localizeContent(item.prompt, currentLocale) }}</p>
        <pre class="item-response">{{ formatResponse(item) }}</pre>

        <div v-if="item.response_id" class="override-row">
          <label>
            Score (0–{{ item.max_points }})
            <input
              v-model="draftScores[item.response_id]"
              type="number"
              step="0.5"
              min="0"
              :max="item.max_points"
            />
          </label>
          <label class="feedback-field">
            Feedback
            <input v-model="draftFeedback[item.response_id]" type="text" />
          </label>
          <button
            type="button"
            class="action-btn primary"
            :disabled="savingId === item.response_id"
            @click="saveOverride(item)"
          >
            {{ savingId === item.response_id ? 'Saving...' : 'Save / Override' }}
          </button>
        </div>
        <p v-else class="inline-muted">Student did not submit a response for this item.</p>
      </article>
    </template>
  </main>
</template>

<style scoped>
.student-grader {
  max-width: 58rem;
  margin: 0 auto;
  padding: 1.5rem 1rem 3rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.sg-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}

.sg-header h1 {
  margin: 0;
  font-size: 1.5rem;
}

.sg-total {
  margin: 0.2rem 0 0;
  opacity: 0.85;
}

.sg-nav {
  display: flex;
  gap: 0.5rem;
}

.item-card {
  padding: 1rem 1.15rem;
  border: 1px solid rgba(0, 229, 255, 0.25);
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.item-card.needs-grade {
  border-color: rgba(255, 183, 77, 0.65);
}

.item-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.9rem;
}

.badge {
  padding: 0.1rem 0.45rem;
  border-radius: 4px;
  font-size: 0.75rem;
  border: 1px solid rgba(255, 183, 77, 0.6);
  color: #ffb74d;
}

.badge.ok {
  border-color: rgba(0, 229, 255, 0.5);
  color: #00e5ff;
}

.item-prompt {
  margin: 0;
}

.item-response {
  margin: 0;
  padding: 0.65rem 0.8rem;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 6px;
  white-space: pre-wrap;
  font-family: inherit;
}

.override-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.65rem;
}

.override-row label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.82rem;
}

.override-row input {
  padding: 0.4rem 0.55rem;
  border: 1px solid rgba(0, 229, 255, 0.35);
  border-radius: 6px;
  background: transparent;
  color: inherit;
}

.feedback-field {
  flex: 1;
  min-width: 12rem;
}

.action-btn {
  padding: 0.45rem 0.9rem;
  border: 1px solid rgba(0, 229, 255, 0.4);
  border-radius: 6px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.action-btn.primary {
  background: #00e5ff;
  color: #0a0f14;
  border-color: #00e5ff;
  font-weight: 600;
}

.action-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.inline-error {
  margin: 0;
  color: #ff8a80;
  font-size: 0.85rem;
}

.inline-muted {
  margin: 0;
  opacity: 0.65;
  font-size: 0.85rem;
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
</style>
