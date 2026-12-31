<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  listManualGrades,
  saveManualGrade,
  type ManualGradeItemDTO,
} from '@/services/engineApi'
import { localizeContent } from '@/utils/localizeContent'
import type { SupportedLocale } from '@/i18n'
import { resolveStudentName } from '@/utils/rosterCrosswalk'
import TeacherAssessmentNav from '@/components/teacher/TeacherAssessmentNav.vue';

const route = useRoute()
const assessmentId = String(route.params.assessmentId)
const { locale } = useI18n()
const currentLocale = computed<SupportedLocale>(() => (locale.value === 'es' ? 'es' : 'en'))

const queue = ref<ManualGradeItemDTO[]>([])
const currentIndex = ref(0)
const scoreInput = ref('')
const feedbackInput = ref('')
const isLoading = ref(true)
const isSaving = ref(false)
const errorMessage = ref<string | null>(null)

const currentEntry = computed<ManualGradeItemDTO | null>(
  () => queue.value[currentIndex.value] ?? null,
)

function loadLocalCrosswalk(): Record<string, string> {
  try {
    const raw = localStorage.getItem('precisemath_roster_crosswalk')
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function displayName(entry: ManualGradeItemDTO): string {
  const crosswalk = loadLocalCrosswalk()
  return crosswalk[entry.player_id] || entry.pseudonym || entry.player_id.slice(0, 8)
}

function syncInputs(): void {
  const entry = currentEntry.value
  scoreInput.value = entry?.current_score != null ? String(entry.current_score) : ''
  feedbackInput.value = ''
  errorMessage.value = null
}

async function loadQueue(): Promise<void> {
  isLoading.value = true
  errorMessage.value = null
  try {
    queue.value = await listManualGrades(assessmentId)
    currentIndex.value = 0
    syncInputs()
  } catch (err: any) {
    errorMessage.value = err?.response?.data?.detail ?? 'Could not load grading queue.'
  } finally {
    isLoading.value = false
  }
}

async function handleSave(): Promise<void> {
  const entry = currentEntry.value
  if (!entry) return
  const raw = String(scoreInput.value ?? '').trim();
  const parsed = Number(raw);
  if (raw === '' || Number.isNaN(parsed)) {
    errorMessage.value = 'Enter a numeric score.'
    return
  }
  if (parsed < 0 || parsed > entry.max_points) {
    errorMessage.value = `Score must be between 0 and ${entry.max_points}.`
    return
  }

  isSaving.value = true
  errorMessage.value = null
  try {
    await saveManualGrade(entry.response_id, parsed, feedbackInput.value.trim() || undefined)
    queue.value.splice(currentIndex.value, 1)
    if (currentIndex.value >= queue.value.length) {
      currentIndex.value = Math.max(0, queue.value.length - 1)
    }
    syncInputs()
  } catch (err: any) {
    errorMessage.value = err?.response?.data?.detail ?? 'Could not save score.'
  } finally {
    isSaving.value = false
  }
}

onMounted(() => {
  void loadQueue()
})
</script>

<template>
  <main class="pm-shell narrow">
    <TeacherAssessmentNav :assessment-id="assessmentId"/>
    <header class="view-header">
      <h1>Speed Grader</h1>
      <span v-if="queue.length > 0" class="pm-muted">
        {{ queue.length }} remaining
      </span>
      <div class="header-actions">
        <RouterLink :to="{ name: 'assessments' }" class="pm-btn small">Assessments</RouterLink>
        <RouterLink :to="{ name: 'assessment-proctor', params: { assessmentId } }" class="pm-btn small">
          Proctor
        </RouterLink>
        <RouterLink :to="{ name: 'assessment-analytics', params: { assessmentId } }" class="pm-btn small">
          Analytics
        </RouterLink>
        <span v-if="queue.length > 0" class="pm-muted">{{ queue.length }} remaining</span>
      </div>
    </header>

    <div v-if="isLoading" class="pm-banner">Loading grading queue...</div>
    <div v-else-if="errorMessage && !currentEntry" class="pm-banner error">
      {{ errorMessage }}
    </div>
    <div v-else-if="!currentEntry" class="pm-banner">
      All constructed responses are graded.
    </div>

    <section v-else class="pm-card">
      <div class="meta-row">
        <strong>{{ resolveStudentName(currentEntry.player_id, currentEntry.pseudonym) }}</strong>
        <strong>{{ displayName(currentEntry) }}</strong>
        <span>Item {{ currentIndex + 1 }} of {{ queue.length }}</span>
      </div>

      <div>
        <h2 class="section-label">Prompt</h2>
        <p
          :key="`prompt-${currentEntry.response_id}-${currentLocale}`"
          v-katex="localizeContent(currentEntry.prompt, currentLocale)"
        />
      </div>

      <div>
        <h2 class="section-label">Student Response</h2>
        <p
          v-if="currentEntry.response_text"
          :key="`resp-${currentEntry.response_id}`"
          v-katex="currentEntry.response_text"
          class="response-text"
        />
        <p v-else class="response-text pm-muted">(empty)</p>
      </div>

      <form class="grade-form" @submit.prevent="handleSave">
        <label class="pm-field">
          <span>Score (0 – {{ currentEntry.max_points }})</span>
          <input
            v-model="scoreInput"
            type="number"
            step="0.5"
            min="0"
            :max="currentEntry.max_points"
            required
          />
        </label>

        <label class="pm-field">
          <span>Feedback (optional)</span>
          <textarea v-model="feedbackInput" rows="2" />
        </label>

        <p v-if="errorMessage" class="pm-msg error">{{ errorMessage }}</p>

        <footer class="grader-footer">
          <button
            type="button"
            class="pm-btn"
            :disabled="currentIndex === 0 || isSaving"
            @click="currentIndex -= 1; syncInputs()"
          >
            Previous
          </button>

          <button
            type="button"
            class="pm-btn"
            :disabled="currentIndex >= queue.length - 1 || isSaving"
            @click="currentIndex += 1; syncInputs()"
          >
            Skip
          </button>

          <button type="submit" class="pm-btn primary" :disabled="isSaving">
            {{ isSaving ? 'Saving...' : 'Save & Next' }}
          </button>
        </footer>
      </form>
    </section>
  </main>
</template>

<style scoped>
.view-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.view-header h1 {
  margin: 0;
  font-size: 1.5rem;
}

.meta-row {
  display: flex;
  justify-content: space-between;
  font-size: 0.9rem;
  opacity: 0.85;
}

.section-label {
  margin: 0 0 0.35rem;
  font-size: 0.9rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  opacity: 0.7;
}

.response-text {
  margin: 0;
  padding: 0.85rem;
  border: 1px solid var(--pm-border-subtle);
  border-radius: var(--pm-radius);
  white-space: pre-wrap;
}

.grade-form {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.grader-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.65rem;
}
</style>
