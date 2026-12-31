<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  createInitialSessionState,
  transitionSession,
  type SessionEffect,
  type SessionEvent,
  type SessionState,
} from '@/domain/sessionMachine'
import type { PlayerResponsePayload } from '@/domain/items'
import { isResponseComplete } from '@/domain/items'
import { getItemRenderer } from '@/components/items/registry'
import { lockAttempt, saveItemResponse, startAttempt, submitAttempt } from '@/services/engineApi'
import { localizeContent } from '@/utils/localizeContent'
import type { SupportedLocale } from '@/i18n'
import { useExamLock } from '@/composables/useExamLock'
import type { ExamLockPolicy } from '@/domain/examLockPolicy'
import {
  FourFunctionCalculator,
  GraphingCalculator,
  ScientificCalculator,
} from '@/features/calculator'

const route = useRoute()
const router = useRouter()
const { locale, t } = useI18n()

const assessmentId = computed(() => String(route.params.assessmentId ?? ''))
const currentLocale = computed<SupportedLocale>(() => (locale.value === 'es' ? 'es' : 'en'))

const state = shallowRef<SessionState>(createInitialSessionState())

const currentItem = computed(() => state.value.items[state.value.currentIndex] ?? null)
const currentResponse = computed<PlayerResponsePayload | null>(() => {
  if (!currentItem.value) return null
  return state.value.responses[currentItem.value.assessment_item_id] ?? null
})
const currentRenderer = computed(() => {
  if (!currentItem.value) return null
  return getItemRenderer(currentItem.value.interaction_type)
})
const isSavingCurrent = computed(() => {
  if (!currentItem.value) return false
  return Boolean(state.value.savingIds[currentItem.value.assessment_item_id])
})

type CalculatorType = 'four_function' | 'scientific' | 'graphing'

const CALC_LABELS: Record<CalculatorType, string> = {
  four_function: 'Basic',
  scientific: 'Scientific',
  graphing: 'Graphing',
}

const availableCalculators = computed<CalculatorType[]>(() =>
  currentItem.value?.calculators ?? [],
)

const activeCalculator = ref<CalculatorType | null>(null)

function toggleCalculator(type: CalculatorType): void {
  activeCalculator.value = activeCalculator.value === type ? null : type
}

watch(availableCalculators, (allowed) => {
  if (activeCalculator.value && !allowed.includes(activeCalculator.value)) {
    activeCalculator.value = null
  }
})

const isFirst = computed(() => state.value.currentIndex === 0)
const isLast = computed(
  () => state.value.items.length > 0 && state.value.currentIndex === state.value.items.length - 1,
)
const isReadOnly = computed(() => state.value.status !== 'active')

const canLeaveCurrentItem = computed(() =>
  state.value.status !== 'active' || isResponseComplete(currentResponse.value),
)

const examPolicy = ref<ExamLockPolicy>({
  forceFullscreen: true,
  lockOnExit: true,
})

const isSessionActive = computed(() =>
  state.value.status === 'active' || state.value.status === 'review',
)

const lockWarning = ref<{ reason: string; secondsLeft: number } | null>(null)
let lockCountdownTimer: number | null = null

// --- Debounced autosave for typing-heavy interaction types ---
const DEBOUNCED_TYPES = new Set(['constructed_response', 'numerical'])
const SAVE_DEBOUNCE_MS = 700

let pendingSaveTimer: number | null = null
let pendingSave: {
  attemptId: string
  assessmentItemId: string
  itemId: string
  payload: PlayerResponsePayload
} | null = null

function clearPendingSaveTimer(): void {
  if (pendingSaveTimer !== null) {
    window.clearTimeout(pendingSaveTimer)
    pendingSaveTimer = null
  }
}

function flushPendingSave(): void {
  clearPendingSaveTimer()
  if (!pendingSave) return
  const toSave = pendingSave
  pendingSave = null
  void runEffect({
    type: 'SAVE_RESPONSE',
    attemptId: toSave.attemptId,
    assessmentItemId: toSave.assessmentItemId,
    itemId: toSave.itemId,
    payload: toSave.payload,
  })
}

function scheduleDebouncedSave(
  attemptId: string,
  assessmentItemId: string,
  itemId: string,
  payload: PlayerResponsePayload,
): void {
  clearPendingSaveTimer()
  pendingSave = { attemptId, assessmentItemId, itemId, payload }
  pendingSaveTimer = window.setTimeout(() => {
    flushPendingSave()
  }, SAVE_DEBOUNCE_MS)
}

function clearLockWarning(shouldResetLatch = false): void {
  if (lockCountdownTimer !== null) {
    window.clearInterval(lockCountdownTimer)
    lockCountdownTimer = null
  }
  lockWarning.value = null
  if (shouldResetLatch) {
    resetLatch()
  }
}

async function commitLock(reason: string): Promise<void> {
  flushPendingSave()
  clearLockWarning(false)
  const attemptId = state.value.attemptId
  dispatch({ type: 'LOCK_DETECTED', reason })
  if (!attemptId) return
  try {
    await lockAttempt(attemptId, reason)
  } catch {
    // Already transitioned UI to locked; backend rejects further writes.
  }
}

function startLockGraceWindow(reason: string): void {
  if (state.value.status === 'locked' || lockCountdownTimer !== null) return

  lockWarning.value = { reason, secondsLeft: 3 }
  lockCountdownTimer = window.setInterval(() => {
    const backInWindow = document.visibilityState === 'visible' && document.hasFocus()
    const fullscreenOk = !examPolicy.value.forceFullscreen || isFullscreen.value
    if (backInWindow && fullscreenOk) {
      clearLockWarning(true)
      return
    }

    if (!lockWarning.value) return
    if (lockWarning.value.secondsLeft <= 1) {
      void commitLock(reason)
    } else {
      lockWarning.value.secondsLeft -= 1
    }
  }, 1000)
}

const { isFullscreen, requestFullscreen, resetLatch } = useExamLock({
  policy: examPolicy,
  isActive: isSessionActive,
  onLock: (reason) => {
    startLockGraceWindow(reason)
  },
})

function dispatch(event: SessionEvent): void {
  const { state: nextState, effects } = transitionSession(state.value, event)
  state.value = nextState
  for (const effect of effects) {
    void runEffect(effect)
  }
}

async function runEffect(effect: SessionEffect): Promise<void> {
  if (effect.type === 'SAVE_RESPONSE') {
    try {
      await saveItemResponse(
        effect.attemptId,
        effect.assessmentItemId,
        effect.itemId,
        effect.payload,
      )
      dispatch({ type: 'SAVE_SUCCEEDED', assessmentItemId: effect.assessmentItemId })
    } catch (err: any) {
      if (err?.response?.status === 409) {
        dispatch({ type: 'LOCK_DETECTED', reason: err.response?.data?.detail ?? 'locked' })
        return
      }
      dispatch({
        type: 'SAVE_FAILED',
        assessmentItemId: effect.assessmentItemId,
        message: err?.response?.data?.detail ?? 'Failed to save response.',
      })
    }
    return
  }

  if (effect.type === 'SUBMIT_ATTEMPT') {
    try {
      const res = await submitAttempt(effect.attemptId)
      dispatch({ type: 'SUBMIT_SUCCEEDED', submittedAt: res.submitted_at })
      await router.push({ name: 'home' })
    } catch (err: any) {
      dispatch({
        type: 'SUBMIT_FAILED',
        message: err?.response?.data?.detail ?? 'Failed to submit assessment.',
      })
    }
  }
}

async function loadSession(): Promise<void> {
  if (!assessmentId.value) {
    dispatch({ type: 'LOAD_FAILED', message: 'Missing assessment ID.' })
    return
  }
  dispatch({ type: 'START_LOAD' })
  try {
    const data = await startAttempt(assessmentId.value, currentLocale.value)
    examPolicy.value = {
      forceFullscreen: data.assessment.force_fullscreen,
      lockOnExit: data.assessment.lock_on_exit,
    }
    dispatch({
      type: 'SESSION_LOADED',
      attemptId: data.attempt_id,
      items: data.items,
      initialResponses: data.initial_responses ?? {},
      isLocked: data.is_locked,
      lockReason: data.lock_reason,
      submittedAt: data.submitted_at,
    })

    const itemCount = data.items?.length ?? 0
    if (itemCount > 0 && state.value.status === 'active') {
      const clampedIndex = Math.max(
        0,
        Math.min(itemCount - 1, data.resume_index ?? 0),
      )
      dispatch({ type: 'NAVIGATE', index: clampedIndex })
    }
  } catch (err: any) {
    dispatch({
      type: 'LOAD_FAILED',
      message: err?.response?.data?.detail ?? 'Could not start assessment.',
    })
  }
}

function isPartialNumeric(payload: PlayerResponsePayload): boolean {
  if (payload.type !== 'numerical') return false
  const s = String(payload.value ?? '').trim()
  if (!s) return false
  return s === '-' || s === '.' || s === '-.' || s.endsWith('/')
}

function onResponseUpdate(payload: PlayerResponsePayload): void {
  const item = currentItem.value
  if (!item) return

  if (DEBOUNCED_TYPES.has(item.interaction_type)) {
    state.value = {
      ...state.value,
      responses: {
        ...state.value.responses,
        [item.assessment_item_id]: payload,
      },
    }
    if (isPartialNumeric(payload)) {
      clearPendingSaveTimer()
      pendingSave = null
      return
    }
    if (state.value.attemptId && state.value.status === 'active') {
      scheduleDebouncedSave(
        state.value.attemptId,
        item.assessment_item_id,
        item.id,
        payload,
      )
    }
    return
  }

  dispatch({
    type: 'RESPONSE_CHANGED',
    assessmentItemId: item.assessment_item_id,
    itemId: item.id,
    payload,
  })
}

function goToIndex(index: number): void {
  flushPendingSave()
  dispatch({ type: 'NAVIGATE', index })
}

function openReview(): void {
  flushPendingSave()
  dispatch({ type: 'OPEN_REVIEW' })
}

function submitFinal(): void {
  flushPendingSave()
  dispatch({ type: 'REQUEST_SUBMIT' })
}

function blockClipboard(e: Event): void {
  if (isSessionActive.value) {
    e.preventDefault()
  }
}

onMounted(() => {
  void loadSession()
})

onBeforeUnmount(() => {
  flushPendingSave()
  clearLockWarning()
})
</script>

<template>
  <div v-if="lockWarning && state.status !== 'locked'" class="pm-banner warning">
    <strong>Warning:</strong> Return to the assessment immediately. Locking in
    <strong>{{ lockWarning.secondsLeft }}s</strong>.
  </div>

  <main
    class="session-page"
    :class="{ 'no-select': isSessionActive }"
    @copy="blockClipboard"
    @paste="blockClipboard"
    @cut="blockClipboard"
    @contextmenu="blockClipboard"
  >
    <div v-if="state.status === 'loading'" class="state-wrap">
      <div class="pm-banner">{{ t('common.loading') }}</div>
    </div>

    <div v-else-if="state.status === 'error'" class="state-wrap">
      <div class="pm-banner error">
        <p>{{ state.errorMessage }}</p>
        <button type="button" class="pm-btn" @click="loadSession">
          {{ t('common.retry') }}
        </button>
      </div>
    </div>

    <div v-else-if="state.status === 'locked'" class="state-wrap">
      <div class="pm-banner locked">
        <h2>{{ t('engine.assessmentLocked') }}</h2>
        <p>{{ t('engine.askTeacherToUnlock') }}</p>
      </div>
    </div>

    <div
      v-else-if="examPolicy.forceFullscreen && !isFullscreen && state.status === 'active'"
      class="state-wrap"
    >
      <section class="pm-shell narrow" style="align-items: center;">
        This assessment requires full-screen mode.
        <button type="button" class="pm-btn primary" @click="requestFullscreen">
          Enter Full Screen and Begin
        </button>
      </section>
    </div>

    <div v-else-if="state.status === 'review'" class="state-wrap">
      <section class="pm-card">
        <h2 class="review-title">{{ t('engine.reviewTitle') }}</h2>
        <p class="pm-muted">{{ t('engine.reviewSubtitle') }}</p>

        <ul class="review-list">
          <li
            v-for="(item, idx) in state.items"
            :key="item.assessment_item_id"
          >
            <button
              type="button"
              class="review-item-btn"
              @click="dispatch({ type: 'BACK_TO_ITEM', index: idx })"
            >
              <span>
                {{ t('engine.questionOf', { current: idx + 1, total: state.items.length }) }}
              </span>
              <span class="review-status">
                {{
                  isResponseComplete(state.responses[item.assessment_item_id])
                    ? t('engine.answered')
                    : t('engine.unanswered')
                }}
              </span>
            </button>
          </li>
        </ul>

        <footer class="review-footer">
          <button
            type="button"
            class="pm-btn"
            @click="dispatch({ type: 'BACK_TO_ITEM', index: state.items.length - 1 })"
          >
            {{ t('common.back') }}
          </button>

          <button
            type="button"
            class="pm-btn primary"
            @click="submitFinal"
          >
            {{ t('engine.submitFinal') }}
          </button>
        </footer>
      </section>
    </div>

    <template v-else-if="currentItem">
      <!-- Cambium-style top toolbar -->
      <header class="cambium-toolbar">
        <div class="toolbar-group">
          <div class="tool-item">
            <button
              type="button"
              class="tool-circle"
              :disabled="isFirst || !canLeaveCurrentItem"
              :aria-label="t('common.back')"
              @click="goToIndex(state.currentIndex - 1)"
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <line x1="19" y1="12" x2="5" y2="12" />
                <polyline points="12 19 5 12 12 5" />
              </svg>
            </button>
            <span class="tool-label">{{ t('common.back') }}</span>
          </div>

          <div class="tool-item">
            <button
              type="button"
              class="tool-circle"
              :disabled="!canLeaveCurrentItem"
              :aria-label="isLast ? t('engine.reviewTitle') : t('common.next')"
              @click="isLast ? openReview() : goToIndex(state.currentIndex + 1)"
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <line x1="5" y1="12" x2="19" y2="12" />
                <polyline points="12 5 19 12 12 19" />
              </svg>
            </button>
            <span class="tool-label">{{ isLast ? 'Review' : t('common.next') }}</span>
          </div>

          <div class="tool-item">
            <button
              type="button"
              class="tool-circle"
              :aria-label="isSavingCurrent ? t('common.loading') : t('engine.responseSaved')"
              @click="flushPendingSave"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                <polyline points="17 21 17 13 7 13 7 21" />
                <polyline points="7 3 7 8 15 8" />
              </svg>
            </button>
            <span class="tool-label">{{ isSavingCurrent ? 'Saving…' : 'Saved' }}</span>
          </div>
        </div>

        <div v-if="availableCalculators.length" class="toolbar-group toolbar-right">
          <div
            v-for="calc in availableCalculators"
            :key="calc"
            class="tool-item"
          >
            <button
              type="button"
              class="tool-circle"
              :class="{ active: activeCalculator === calc }"
              :aria-label="`${activeCalculator === calc ? 'Hide' : 'Open'} ${CALC_LABELS[calc]} Calculator`"
              :title="`${CALC_LABELS[calc]} Calculator`"
              @click="toggleCalculator(calc)"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="4" y="2" width="16" height="20" rx="2" />
                <rect x="7" y="5" width="10" height="4" rx="0.5" fill="currentColor" opacity="0.25" />
                <circle cx="8" cy="13" r="0.9" fill="currentColor" stroke="none" />
                <circle cx="12" cy="13" r="0.9" fill="currentColor" stroke="none" />
                <circle cx="16" cy="13" r="0.9" fill="currentColor" stroke="none" />
                <circle cx="8" cy="17" r="0.9" fill="currentColor" stroke="none" />
                <circle cx="12" cy="17" r="0.9" fill="currentColor" stroke="none" />
                <line x1="16" y1="15.5" x2="16" y2="18.5" stroke-width="2" />
              </svg>
            </button>
            <span class="tool-label">{{ CALC_LABELS[calc] }}</span>
          </div>
        </div>
      </header>

      <div v-if="state.errorMessage" class="item-stage">
        <div class="pm-banner error">{{ state.errorMessage }}</div>
      </div>

      <!-- Full-width item stage -->
      <section class="item-stage">
        <div class="item-index-bar">
          <span class="item-badge">{{ state.currentIndex + 1 }}</span>
          <span class="item-progress">
            {{
              t('engine.questionOf', {
                current: state.currentIndex + 1,
                total: state.items.length,
              })
            }}
          </span>
        </div>

        <div class="item-body">
          <p
            :key="`${currentItem.assessment_item_id}-${currentLocale}`"
            v-katex="localizeContent(currentItem.prompt, currentLocale)"
            class="item-prompt"
          />

          <component
            :is="currentRenderer"
            v-if="currentRenderer"
            :item="currentItem"
            :model-value="currentResponse"
            :locale="currentLocale"
            :disabled="isReadOnly"
            @update:model-value="onResponseUpdate"
            @blur="flushPendingSave"
          />
          <p v-else class="pm-muted">
            Unsupported interaction type: {{ currentItem.interaction_type }}
          </p>
        </div>

        <p v-if="!canLeaveCurrentItem" class="pm-muted guard-note">
          {{ t('engine.responseRequired') }}
        </p>
      </section>
    </template>

    <FourFunctionCalculator
      :open="activeCalculator === 'four_function'"
      @close="activeCalculator = null"
    />
    <ScientificCalculator
      :open="activeCalculator === 'scientific'"
      @close="activeCalculator = null"
    />
    <GraphingCalculator
      :open="activeCalculator === 'graphing'"
      @close="activeCalculator = null"
    />
  </main>
</template>

<style scoped>
.session-page {
  width: 100%;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.state-wrap {
  width: 100%;
  max-width: 200rem;
  margin: 2rem auto;
  padding: 0 1.25rem;
}

/* Cambium-style top navigation & tools strip */
.cambium-toolbar {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 0.65rem 1.25rem 0.55rem;
  border-bottom: 1px solid var(--pm-border);
  box-sizing: border-box;
}

.toolbar-group {
  display: flex;
  align-items: flex-start;
  gap: 0.9rem;
}

.toolbar-right {
  margin-left: auto;
}

.tool-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.2rem;
  min-width: 3rem;
}

.tool-circle {
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 50%;
  border: 1px solid var(--pm-border);
  background: transparent;
  color: var(--pm-accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.tool-circle:hover:not(:disabled) {
  background: var(--pm-accent-soft);
  border-color: var(--pm-accent);
}

.tool-circle.active {
  background: var(--pm-accent);
  border-color: var(--pm-accent);
  color: var(--pm-accent-ink);
}

.tool-circle:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.tool-label {
  font-size: 0.7rem;
  line-height: 1.1;
  opacity: 0.8;
  white-space: nowrap;
}

/* Full-width item stage (capped comfortably on ultrawide monitors) */
.item-stage {
  width: 70rem;
  max-width: 100rem;
  margin: 0 auto;
  padding: 2rem 2rem 4rem;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.item-index-bar {
  display: flex;
  align-items: flex-end;
  gap: 0.85rem;
  border-bottom: 1.5px solid var(--pm-accent);
}

.item-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 2.25rem;
  height: 2.25rem;
  padding: 0 0.6rem;
  background: var(--pm-accent);
  color: var(--pm-accent-ink);
  font-weight: 700;
  font-size: 1.05rem;
}

.item-progress {
  font-size: 0.82rem;
  opacity: 0.7;
  padding-bottom: 0.35rem;
}

.item-body {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.item-prompt {
  margin: 0;
  font-size: 1.15rem;
  line-height: 1.6;
}

.guard-note {
  margin-top: 0.5rem;
}

.pm-banner.locked {
  border-color: var(--pm-warning-border);
}

.no-select {
  user-select: none;
  -webkit-user-select: none;
}

.no-select input,
.no-select textarea,
.no-select math-field {
  user-select: text;
  -webkit-user-select: text;
}

.review-title {
  margin: 0;
  font-size: 1.35rem;
}

.review-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.review-item-btn {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  border: 1px solid var(--pm-border);
  border-radius: var(--pm-radius);
  background: transparent;
  color: inherit;
  font-family: inherit;
  font-size: 0.95rem;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.review-item-btn:hover {
  border-color: var(--pm-accent);
  background: var(--pm-accent-soft);
}

.review-status {
  font-size: 0.82rem;
  opacity: 0.8;
}

.review-footer {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
}
</style>
