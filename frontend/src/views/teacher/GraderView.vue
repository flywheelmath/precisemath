<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  getAttemptGradeDetail,
  listAssessmentAttempts,
  listAssessments,
  listManualGrades,
  saveManualGrade,
  type AssessmentSummaryDTO,
  type AttemptGradeDetailDTO,
  type AttemptGradeItemDTO,
  type ManualGradeItemDTO,
  type ProctorAttemptDTO,
} from '@/services/engineApi'
import { localizeContent } from '@/utils/localizeContent'
import type { SupportedLocale } from '@/i18n'
import { useCrosswalkStore } from '@/stores/crosswalk'
import TeacherAssessmentNav from '@/components/teacher/TeacherAssessmentNav.vue'

type GradeMode = 'item' | 'student'
type ItemFilter = 'ungraded' | 'manual' | 'all'

const route = useRoute()
const crosswalk = useCrosswalkStore()
const { locale } = useI18n()
const currentLocale = computed<SupportedLocale>(() => (locale.value === 'es' ? 'es' : 'en'))

const assessmentId = computed(() => String(route.params.assessmentId))

const mode = ref<GradeMode>(route.params.attemptId ? 'student' : 'item')
const itemFilter = ref<ItemFilter>(mode.value === 'item' ? 'manual' : 'all')
const visibleLimit = ref(10)

const assessmentMeta = ref<AssessmentSummaryDTO | null>(null)
const attempts = ref<ProctorAttemptDTO[]>([])
const manualQueue = ref<ManualGradeItemDTO[]>([])
const studentDetail = ref<AttemptGradeDetailDTO | null>(null)

const selectedItemKey = ref<string>('all')
const selectedAttemptId = ref<string>(route.params.attemptId ? String(route.params.attemptId) : '')

const draftScores = reactive<Record<string, string>>({})
const draftFeedback = reactive<Record<string, string>>({})
const savingId = ref<string | null>(null)
const savedFlashId = ref<string | null>(null)
const isLoading = ref(true)
const isStudentLoading = ref(false)
const errorMessage = ref<string | null>(null)

const assessmentTitle = computed(() => {
  if (!assessmentMeta.value) return 'Grader'
  return localizeContent(assessmentMeta.value.title, currentLocale.value)
})

const itemOptions = computed(() => {
  const seen = new Map<string, string>()
  for (const row of manualQueue.value) {
    const key = localizeContent(row.prompt, currentLocale.value)
    if (!seen.has(key)) seen.set(key, key)
  }
  return Array.from(seen.keys())
})

const filteredItemRows = computed(() => {
  return manualQueue.value.filter((row) => {
    if (selectedItemKey.value !== 'all') {
      const promptText = localizeContent(row.prompt, currentLocale.value)
      if (promptText !== selectedItemKey.value) return false
    }
    if (itemFilter.value === 'ungraded') return row.current_score == null
    return true // 'manual' and 'all' show all rows returned by listManualGrades
  })
})

const visibleItemRows = computed(() => filteredItemRows.value.slice(0, visibleLimit.value))

const filteredStudentItems = computed(() => {
  if (!studentDetail.value) return []
  return studentDetail.value.items.filter((item) => {
    if (itemFilter.value === 'ungraded') return item.needs_manual_grade
    if (itemFilter.value === 'manual') {
      return item.needs_manual_grade || item.interaction_type === 'constructed_response'
    }
    return true
  })
})

const visibleStudentItems = computed(() => filteredStudentItems.value.slice(0, visibleLimit.value))

const liveStudentTotal = computed(() => {
  if (!studentDetail.value) return 0
  return studentDetail.value.items.reduce((sum, item) => sum + (item.score ?? 0), 0)
})

function studentName(playerId: string, pseudonym?: string | null): string {
  return crosswalk.resolveName(playerId, pseudonym ?? undefined)
}

function formatResponse(item: AttemptGradeItemDTO): string {
  if (!item.payload) return '(no response)'
  if (item.payload.type === 'mc') return String(item.payload.choice_id ?? '(none)')
  if (item.payload.type === 'sata') return (item.payload.choice_ids ?? []).join(', ') || '(none)'
  if (item.payload.type === 'numerical') return String(item.payload.value ?? '')
  if (item.payload.type === 'constructed_response') return String(item.payload.text ?? '')
  return JSON.stringify(item.payload)
}

function seedDraftsFromQueue(rows: ManualGradeItemDTO[]): void {
  for (const r of rows) {
    if (!(r.response_id in draftScores)) {
      draftScores[r.response_id] = r.current_score != null ? String(r.current_score) : ''
    }
    if (!(r.response_id in draftFeedback)) {
      draftFeedback[r.response_id] = ''
    }
  }
}

function seedDraftsFromStudent(detail: AttemptGradeDetailDTO): void {
  for (const item of detail.items) {
    if (item.response_id) {
      draftScores[item.response_id] = item.score != null ? String(item.score) : ''
      draftFeedback[item.response_id] = item.feedback ?? ''
    }
  }
}

async function loadBase(): Promise<void> {
  isLoading.value = true
  errorMessage.value = null
  try {
    const [allAssessments, attemptList, queue] = await Promise.all([
      listAssessments().catch(() => [] as AssessmentSummaryDTO[]),
      listAssessmentAttempts(assessmentId.value),
      listManualGrades(assessmentId.value),
    ])
    assessmentMeta.value = allAssessments.find((a) => a.id === assessmentId.value) ?? null
    attempts.value = attemptList
    manualQueue.value = queue
    seedDraftsFromQueue(queue)

    if (!selectedAttemptId.value && attemptList.length > 0) {
      const firstUngraded = attemptList.find((a: any) => a.needs_manual_grade)
      const fallback = firstUngraded ?? attemptList[0]
      if (fallback) {
        selectedAttemptId.value =fallback.attempt_id 
      }
    }

    if (mode.value === 'student' && selectedAttemptId.value) {
      await loadStudentDetail(selectedAttemptId.value)
    }
  } catch (err: any) {
    errorMessage.value = err?.response?.data?.detail ?? 'Could not load grading data.'
  } finally {
    isLoading.value = false
  }
}

async function loadStudentDetail(attemptId: string): Promise<void> {
  if (!attemptId) {
    studentDetail.value = null
    return
  }
  isStudentLoading.value = true
  errorMessage.value = null
  try {
    const detail = await getAttemptGradeDetail(attemptId)
    studentDetail.value = detail
    seedDraftsFromStudent(detail)
  } catch (err: any) {
    errorMessage.value = err?.response?.data?.detail ?? 'Could not load student attempt.'
  } finally {
    isStudentLoading.value = false
  }
}

async function saveItemGrade(row: ManualGradeItemDTO): Promise<void> {
  const raw = String(draftScores[row.response_id] ?? '').trim()
  const parsed = Number(raw)
  if (raw === '' || Number.isNaN(parsed) || parsed < 0 || parsed > row.max_points) {
    errorMessage.value = `Score must be between 0 and ${row.max_points}.`
    return
  }

  savingId.value = row.response_id
  errorMessage.value = null
  try {
    await saveManualGrade(
      row.response_id,
      parsed,
      draftFeedback[row.response_id]?.trim() || undefined,
    )
    row.current_score = parsed
    savedFlashId.value = row.response_id
    setTimeout(() => {
      if (savedFlashId.value === row.response_id) savedFlashId.value = null
    }, 1500)
  } catch (err: any) {
    errorMessage.value = err?.response?.data?.detail ?? 'Could not save score.'
  } finally {
    savingId.value = null
  }
}

async function saveStudentOverride(item: AttemptGradeItemDTO): Promise<void> {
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
    savedFlashId.value = item.response_id
    setTimeout(() => {
      if (savedFlashId.value === item.response_id) savedFlashId.value = null
    }, 1500)
  } catch (err: any) {
    errorMessage.value = err?.response?.data?.detail ?? 'Could not save score override.'
  } finally {
    savingId.value = null
  }
}

function setMode(next: GradeMode): void {
  mode.value = next
  visibleLimit.value = 10
  if (next === 'item') {
    itemFilter.value = 'manual'
  } else {
    itemFilter.value = 'all'
    if (selectedAttemptId.value && !studentDetail.value) {
      void loadStudentDetail(selectedAttemptId.value)
    }
  }
}

const pickerOpen = ref(false)
const pickerRef = ref<HTMLElement | null>(null)

const selectedItemLabel = computed(() => {
  if (selectedItemKey.value === 'all') return 'All items'
  return selectedItemKey.value.length > 60
    ? `${selectedItemKey.value.slice(0, 60)}…`
    : selectedItemKey.value
})

const selectedStudentLabel = computed(() => {
  const match = attempts.value.find((a) => a.attempt_id === selectedAttemptId.value)
  if (!match) return 'Select student…'
  return `${studentName(match.player_id, match.pseudonym)} (${match.status})`
})

function selectItemOption(key: string): void {
  selectedItemKey.value = key
  visibleLimit.value = 10
  pickerOpen.value = false
}

function selectStudentOption(attemptId: string): void {
  selectedAttemptId.value = attemptId
  visibleLimit.value = 10
  pickerOpen.value = false
}

function onClickOutside(event: MouseEvent): void {
  if (pickerRef.value && !pickerRef.value.contains(event.target as Node)) {
    pickerOpen.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', onClickOutside)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onClickOutside)
})

watch(
  () => route.params.attemptId,
  (id) => {
    if (id) {
      mode.value = 'student'
      selectedAttemptId.value = String(id)
    }
  },
)

watch(selectedAttemptId, (id) => {
  visibleLimit.value = 10
  if (mode.value === 'student' && id) {
    void loadStudentDetail(id)
  }
})

watch(assessmentId, () => {
  void loadBase()
})

onMounted(() => {
  void loadBase()
})
</script>

<template>
  <main class="pm-shell">
    <header class="view-header">
      <div class="title-block">
        <h1>{{ assessmentTitle }}</h1>
        <p v-if="assessmentMeta" class="pm-muted meta-row">
          <span>{{ assessmentMeta.item_count }} items</span>
          <span v-if="assessmentMeta.time_limit_seconds">
            &middot; {{ Math.ceil(assessmentMeta.time_limit_seconds / 60) }} min
          </span>
          <span class="pm-badge">
            {{ assessmentMeta.is_public ? 'Public' : 'Private' }}
          </span>
          <span
            v-if="assessmentMeta.force_fullscreen || assessmentMeta.lock_on_exit"
            class="pm-badge mid"
          >
            Proctored
          </span>
        </p>
      </div>

      <div class="header-actions">
        <button type="button" class="pm-btn small" @click="loadBase">Refresh</button>
      </div>
    </header>

    <TeacherAssessmentNav :assessment-id="assessmentId" />

    <section class="grader-toolbar">
      <div class="mode-switch">
        <button
          type="button"
          class="pm-btn small"
          :class="{ primary: mode === 'item' }"
          @click="setMode('item')"
        >
          By Item ({{ manualQueue.length }})
        </button>
        <button
          type="button"
          class="pm-btn small"
          :class="{ primary: mode === 'student' }"
          @click="setMode('student')"
        >
          By Student ({{ attempts.length }})
        </button>
      </div>

      <div class="filter-controls">
        <div ref="pickerRef" class="custom-select">
          <button
            type="button"
            class="pm-input custom-select-trigger"
            :aria-expanded="pickerOpen"
            @click="pickerOpen = !pickerOpen"
          >
            <span class="trigger-text">
              {{ mode === 'item' ? selectedItemLabel : selectedStudentLabel }}
            </span>
            <span class="caret" aria-hidden="true">▾</span>
          </button>

          <ul v-if="pickerOpen" class="custom-select-menu" role="listbox">
            <template v-if="mode === 'item'">
              <li
                class="custom-select-option"
                :class="{ active: selectedItemKey === 'all' }"
                role="option"
                @click="selectItemOption('all')"
              >
                All items
              </li>
              <li
                v-for="opt in itemOptions"
                :key="opt"
                class="custom-select-option"
                :class="{ active: selectedItemKey === opt }"
                role="option"
                @click="selectItemOption(opt)"
              >
                {{ opt }}
              </li>
            </template>

            <template v-else>
              <li
                v-for="a in attempts"
                :key="a.attempt_id"
                class="custom-select-option"
                :class="{ active: selectedAttemptId === a.attempt_id }"
                role="option"
                @click="selectStudentOption(a.attempt_id)"
              >
                {{ studentName(a.player_id, a.pseudonym) }} ({{ a.status }})
              </li>
            </template>
          </ul>
        </div>

        <fieldset class="radio-group" @change="visibleLimit = 10">
          <label class="radio-row">
            <input v-model="itemFilter" type="radio" name="item-filter" value="ungraded" />
            <span>Ungraded</span>
          </label>
          <label class="radio-row">
            <input v-model="itemFilter" type="radio" name="item-filter" value="manual" />
            <span>Manual score</span>
          </label>
          <label class="radio-row">
            <input v-model="itemFilter" type="radio" name="item-filter" value="all" />
            <span>All items</span>
          </label>
        </fieldset>
      </div>
    </section>

    <p v-if="errorMessage" class="pm-msg error">{{ errorMessage }}</p>

    <div v-if="isLoading" class="pm-banner">Loading grading data...</div>

    <!-- BY ITEM MODE -->
    <template v-else-if="mode === 'item'">
      <div v-if="filteredItemRows.length === 0" class="pm-banner">
        {{
          itemFilter === 'ungraded'
            ? 'All matching responses are graded.'
            : 'No constructed responses found.'
        }}
      </div>

      <div v-else class="card-stack">
        <article
          v-for="row in visibleItemRows"
          :key="row.response_id"
          class="pm-card grade-card"
          :class="{ 'needs-grade': row.current_score == null }"
        >
          <div class="card-head">
            <strong>{{ studentName(row.player_id, row.pseudonym) }}</strong>
            <span v-if="row.current_score == null" class="pm-badge mid">Needs grading</span>
            <span v-else class="pm-badge high">
              Scored ({{ row.current_score }}/{{ row.max_points }})
            </span>
          </div>

          <p
            :key="`ip-${row.response_id}-${currentLocale}`"
            v-katex="localizeContent(row.prompt, currentLocale)"
            class="item-prompt"
          />
          <pre
            v-if="row.response_text"
            :key="`ir-${row.response_id}`"
            v-katex="row.response_text"
            class="item-response"
          />
          <p v-else class="item-response pm-muted">(empty)</p>

          <form class="override-row" @submit.prevent="saveItemGrade(row)">
            <label class="pm-field compact">
              <span>Score (0–{{ row.max_points }})</span>
              <input
                v-model="draftScores[row.response_id]"
                type="number"
                step="0.5"
                min="0"
                :max="row.max_points"
              />
            </label>
            <label class="pm-field feedback-field">
              <span>Feedback</span>
              <input v-model="draftFeedback[row.response_id]" type="text" />
            </label>
            <button
              type="submit"
              class="pm-btn primary small"
              :disabled="savingId === row.response_id"
            >
              {{
                savingId === row.response_id
                  ? 'Saving…'
                  : savedFlashId === row.response_id
                    ? 'Saved'
                    : 'Save'
              }}
            </button>
          </form>
        </article>

        <div v-if="filteredItemRows.length > visibleLimit" class="load-more-row">
          <button type="button" class="pm-btn small" @click="visibleLimit += 10">
            Load 10 more ({{ filteredItemRows.length - visibleLimit }} remaining)
          </button>
          <button type="button" class="pm-btn small" @click="visibleLimit = filteredItemRows.length">
            Show all ({{ filteredItemRows.length }})
          </button>
        </div>
      </div>
    </template>

    <!-- BY STUDENT MODE -->
    <template v-else>
      <div v-if="isStudentLoading" class="pm-banner">Loading student attempt...</div>
      <div v-else-if="!studentDetail" class="pm-banner">Select a student attempt above.</div>
      <template v-else>
        <p class="sg-total">
          <strong>{{ studentName(studentDetail.player_id, studentDetail.pseudonym) }}</strong>
          &middot; Total: <strong>{{ liveStudentTotal }}</strong> / {{ studentDetail.total_max }}
        </p>

        <div v-if="filteredStudentItems.length === 0" class="pm-banner">
          {{
            itemFilter === 'ungraded'
              ? 'No ungraded items for this student.'
              : itemFilter === 'manual'
                ? 'No manual-score items for this student.'
                : 'No items found.'
          }}
        </div>

        <div v-else class="card-stack">
          <article
            v-for="(item, idx) in visibleStudentItems"
            :key="item.item_id"
            class="pm-card grade-card"
            :class="{ 'needs-grade': item.needs_manual_grade }"
          >
            <div class="card-head">
              <span><strong>Q{{ idx + 1 }}</strong> &middot; {{ item.interaction_type }}</span>
              <span v-if="item.needs_manual_grade" class="pm-badge mid">Needs grading</span>
              <span v-else class="pm-badge high">
                Scored ({{ item.score ?? 0 }}/{{ item.max_points }})
              </span>
            </div>

            <p
              :key="`sp-${item.item_id}-${currentLocale}`"
              v-katex="localizeContent(item.prompt, currentLocale)"
              class="item-prompt"
            />
            <pre
              :key="`sr-${item.item_id}-${item.response_id ?? 'none'}`"
              v-katex="formatResponse(item)"
              class="item-response"
            />

            <form
              v-if="item.response_id"
              class="override-row"
              @submit.prevent="saveStudentOverride(item)"
            >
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
                type="submit"
                class="pm-btn primary small"
                :disabled="savingId === item.response_id"
              >
                {{
                  savingId === item.response_id
                    ? 'Saving…'
                    : savedFlashId === item.response_id
                      ? 'Saved'
                      : 'Save'
                }}
              </button>
            </form>
            <p v-else class="pm-muted">Student did not submit a response for this item.</p>
          </article>

          <div v-if="filteredStudentItems.length > visibleLimit" class="load-more-row">
            <button type="button" class="pm-btn small" @click="visibleLimit += 10">
              Load 10 more ({{ filteredStudentItems.length - visibleLimit }} remaining)
            </button>
            <button type="button" class="pm-btn small" @click="visibleLimit = filteredStudentItems.length">
              Show all ({{ filteredStudentItems.length }})
            </button>
          </div>
        </div>
      </template>
    </template>
  </main>
</template>

<style scoped>
.breadcrumb-row {
  margin-bottom: 0.4rem;
}

.back-link {
  font-size: 0.85rem;
  text-decoration: none;
  color: inherit;
  opacity: 0.75;
}

.back-link:hover {
  opacity: 1;
  text-decoration: underline;
}

.view-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-bottom: 0.75rem;
}

.title-block h1 {
  margin: 0 0 0.25rem;
  font-size: 1.5rem;
}

.meta-row {
  margin: 0;
  font-size: 0.85rem;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.grader-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin: 0.75rem 0 1rem;
}

.filter-controls {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.6rem;
}

.mode-switch,
.load-more-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.6rem;
}

.radio-group {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  border: 0;
}

.radio-row {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.88rem;
  cursor: pointer;
}

.sg-total {
  margin: 0 0 0.75rem;
  opacity: 0.9;
}

.card-stack {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.grade-card.needs-grade {
  border-color: var(--pm-warning-border);
}

.card-head {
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

.custom-select {
  position: relative;
  min-width: 16rem;
  max-width: 28rem;
}

.custom-select-trigger {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  text-align: left;
  cursor: pointer;
}

.trigger-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.caret {
  flex-shrink: 0;
  opacity: 0.7;
}

.custom-select-menu {
  position: absolute;
  top: calc(100% + 0.25rem);
  left: 0;
  min-width: 100%;
  max-width: min(36rem, 90vw);
  max-height: min(26rem, 65vh);
  overflow-y: auto;
  margin: 0;
  padding: 0.25rem 0;
  list-style: none;
  background: #ffffff;
  color: #111827;
  border: 1px solid #d1d5db;
  border-radius: 0.5rem;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.2);
  z-index: 40;
}

.custom-select-option {
  padding: 0.45rem 0.75rem;
  font-size: 0.9rem;
  cursor: pointer;
  white-space: normal;
}

.custom-select-option:hover {
  background: #f3f4f6;
}

.custom-select-option.active {
  background: #e5e7eb;
  font-weight: 600;
}
</style>
