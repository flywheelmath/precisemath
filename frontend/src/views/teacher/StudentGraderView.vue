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
import TeacherAssessmentNav from '@/components/teacher/TeacherAssessmentNav.vue';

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
  <main class="pm-shell narrow">
    <TeacherAssessmentNav :assessment-id="assessmentId"/>
    <header class="view-header">
      <div>
        <h1>{{ studentLabel || 'Student Grading' }}</h1>
        <p v-if="detail" class="sg-total">
          Total: <strong>{{ liveTotal }}</strong> / {{ detail.total_max }}
        </p>
      </div>

      <div class="sg-nav">
        <button
          type="button"
          class="pm-btn"
          :disabled="currentAttemptIdx <= 0"
          @click="goToAttempt(currentAttemptIdx - 1)"
        >
          Prev Student
        </button>
        <button
          type="button"
          class="pm-btn"
          :disabled="currentAttemptIdx < 0 || currentAttemptIdx >= allAttempts.length - 1"
          @click="goToAttempt(currentAttemptIdx + 1)"
        >
          Next Student
        </button>
        <RouterLink :to="{ name: 'assessment-proctor', params: { assessmentId } }" class="pm-btn small">
          Proctor
        </RouterLink>
        <RouterLink :to="{ name: 'assessment-speed-grader', params: { assessmentId } }" class="pm-btn small">
          Speed Grader
        </RouterLink>
        <RouterLink :to="{ name: 'assessment-analytics', params: { assessmentId } }" class="pm-btn small">
          Analytics
        </RouterLink>
      </div>
    </header>

    <div v-if="isLoading" class="pm-banner">Loading student attempt...</div>
    <div v-else-if="errorMessage && !detail" class="pm-banner error">{{ errorMessage }}</div>

    <template v-else-if="detail">
      <p v-if="errorMessage" class="pm-msg error">{{ errorMessage }}</p>

      <article
        v-for="(item, idx) in detail.items"
        :key="item.item_id"
        class="pm-card"
        :class="{ 'needs-grade': item.needs_manual_grade }"
      >
        <div class="item-head">
          <span>
            <strong>Q{{ idx + 1 }}</strong> · {{ item.interaction_type }}
          </span>
          <span v-if="item.needs_manual_grade" class="pm-badge mid">Needs grading</span>
          <span v-else class="pm-badge high">Scored</span>
        </div>

        <p
          :key="`prompt-${item.item_id}-${currentLocale}`"
          v-katex="localizeContent(item.prompt, currentLocale)"
          class="item-prompt"
        />
        <pre
          :key="`resp-${item.item_id}-${item.response_id ?? 'none'}`"
          v-katex="formatResponse(item)"
          class="item-response"
        />

        <div v-if="item.response_id" class="override-row">
          <label class="pm-field compact">
            <span>Score (0–{{ item.max_points }})</span>
            <input
              v-model="draftScores[item.response_id]"
              type="number"
              step="0.5"
              min="0"
              :max="item.max_points"
            />
          </label>
          <label class="pm-field feedback-field">
            <span>Feedback</span>
            <input v-model="draftFeedback[item.response_id]" type="text" />
          </label>
          <button
            type="button"
            class="pm-btn primary"
            :disabled="savingId === item.response_id"
            @click="saveOverride(item)"
          >
            {{ savingId === item.response_id ? 'Saving...' : 'Save / Override' }}
          </button>
        </div>
        <p v-else class="pm-muted">Student did not submit a response for this item.</p>
      </article>
    </template>
  </main>
</template>

<style scoped>
.view-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}

.view-header h1 {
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

.pm-card.needs-grade {
  border-color: var(--pm-warning-border);
}

.item-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.9rem;
}

.item-prompt {
  margin: 0;
}

.item-response {
  margin: 0;
  padding: 0.65rem 0.8rem;
  border: 1px solid var(--pm-border-subtle);
  border-radius: var(--pm-radius);
  white-space: pre-wrap;
  font-family: inherit;
}

.override-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.65rem;
}

.feedback-field {
  flex: 1;
  min-width: 12rem;
}
</style>
