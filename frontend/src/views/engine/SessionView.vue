<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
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
import { FourFunctionCalculator } from '@/features/calculator'
import { ScientificCalculator } from '@/features/calculator'
import { GraphingCalculator } from '@/features/calculator'

const route = useRoute()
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
  four_function: 'Basic Calculator',
  scientific: 'Scientific Calculator',
  graphing: 'Graphing Calculator',
}

const availableCalculators = computed<CalculatorType[]>(() =>
  currentItem.value?.calculators ?? [],
)

const activeCalculator = ref<CalculatorType | null>(null);

function toggleCalculator(type: CalculatorType): void {
  activeCalculator.value = activeCalculator.value === type ? null : type
}

watch(availableCalculators, (allowed) => {
  if (activeCalculator.value && !allowed.includes(activeCalculator.value)) {
    activeCalculator.value = null
  }
});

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

const showCalculator = ref(false)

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
      initialResponses: data.responses ?? data.initial_responses,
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
    console.log(err)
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
  <div v-if="lockWarning && state.status !== 'locked'" class="session-banner warning">
    <strong>Warning:</strong> Return to the assessment immediately. Locking in
    <strong>{{ lockWarning.secondsLeft }}s</strong>.
  </div>

  <main
    class="session-shell"
    :class="{ 'no-select': isSessionActive }"
    @copy="blockClipboard"
    @paste="blockClipboard"
    @cut="blockClipboard"
    @contextmenu="blockClipboard"
  >
    <div v-if="state.status === 'loading'" class="session-banner">
      {{ t('common.loading') }}
    </div>

    <div v-else-if="state.status === 'error'" class="session-banner error">
      <p>{{ state.errorMessage }}</p>
      <button type="button" class="nav-btn" @click="loadSession">
        {{ t('common.retry') }}
      </button>
    </div>

    <div v-else-if="state.status === 'locked'" class="session-banner locked">
      <h2>{{ t('engine.assessmentLocked') }}</h2>
      <p>{{ t('engine.askTeacherToUnlock') }}</p>
    </div>

    <section
      v-else-if="examPolicy.forceFullscreen && !isFullscreen && state.status === 'active'"
      class="session-banner"
    >
      <p>This assessment requires full-screen mode.</p>
      <button type="button" class="nav-btn primary" @click="requestFullscreen">
        Enter Full Screen &amp; Begin
      </button>
    </section>

    <section v-else-if="state.status === 'review'" class="review-panel">
      <h2>{{ t('engine.reviewTitle') }}</h2>
      <p class="review-subtitle">{{ t('engine.reviewSubtitle') }}</p>

      <ul class="review-list">
        <li
          v-for="(item, idx) in state.items"
          :key="item.assessment_item_id"
          class="review-row"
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

      <footer class="session-footer">
        <button
          type="button"
          class="nav-btn"
          @click="dispatch({ type: 'BACK_TO_ITEM', index: state.items.length - 1 })"
        >
          {{ t('common.back') }}
        </button>

        <button
          type="button"
          class="nav-btn primary"
          @click="submitFinal"
        >
          {{ t('engine.submitFinal') }}
        </button>
      </footer>
    </section>

    <template v-else-if="currentItem">
      <header class="session-header">
        <div class="header-left">
          <span>
            {{
              t('engine.questionOf', {
                current: state.currentIndex + 1,
                total: state.items.length,
              })
            }}
          </span>
          <span class="save-indicator">
            {{ isSavingCurrent ? t('common.loading') : t('engine.responseSaved') }}
          </span>
        </div>


        <div v-if="availableCalculators.length" class="calc-toggle-group">
          <div
            v-for="calc in availableCalculators"
            :key="calc"
            class="calc-toggle-item"
          >
            <button
              type="button"
              class="nav-btn calc-toggle-btn"
              :class="{ primary: activeCalculator === calc }"
              :aria-label="`${activeCalculator === calc ? 'Hide' : 'Open'} ${CALC_LABELS[calc]}`"
              :title="CALC_LABELS[calc]"
              @click="toggleCalculator(calc)"
            >
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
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
            <span class="calc-toggle-label">{{ CALC_LABELS[calc] }}</span>
          </div>
        </div>
      </header>

      <div v-if="state.errorMessage" class="session-banner error">
        {{ state.errorMessage }}
      </div>

      <section class="item-card">
        <p class="item-prompt">
          {{ localizeContent(currentItem.prompt, currentLocale) }}
        </p>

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
        <p v-else class="unsupported-note">
          Unsupported interaction type: {{ currentItem.interaction_type }}
        </p>
      </section>

      <p v-if="!canLeaveCurrentItem" class="guard-note">
        {{ t('engine.responseRequired') }}
      </p>

      <footer class="session-footer">
        <button
          type="button"
          class="nav-btn"
          :disabled="isFirst || !canLeaveCurrentItem"
          @click="goToIndex(state.currentIndex - 1)"
        >
          {{ t('common.back') }}
        </button>

        <button
          type="button"
          class="nav-btn primary"
          :disabled="!canLeaveCurrentItem"
          @click="isLast ? openReview() : goToIndex(state.currentIndex + 1)"
        >
          {{ t('common.next') }}
        </button>
      </footer>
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
.session-shell {
  max-width: 48rem;
  margin: 0 auto;
  padding: 1.5rem 1rem 3rem;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.session-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  font-size: 0.9rem;
  opacity: 0.85;
}

.header-left {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.calc-toggle-group {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  margin-left: auto;
}

.calc-toggle-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
}

.calc-toggle-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  padding: 0;
  color: #00e5ff;
  flex-shrink: 0;
}

.calc-toggle-btn.primary {
  color: #0a0f14;
}

.calc-toggle-btn svg {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  display: block;
}

.calc-toggle-label {
  font-size: 0.68rem;
  line-height: 1.15;
  text-align: center;
  max-width: 4.5rem;
  opacity: 0.8;
}

.save-indicator {
  font-size: 0.8rem;
  opacity: 0.7;
}

.item-card {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  padding: 1.5rem;
  border: 1px solid rgba(0, 229, 255, 0.25);
  border-radius: 8px;
}

.item-prompt {
  margin: 0;
  font-size: 1.1rem;
  line-height: 1.5;
}

.session-footer {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
}

.nav-btn {
  padding: 0.6rem 1.2rem;
  border: 1px solid rgba(0, 229, 255, 0.4);
  border-radius: 6px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.nav-btn.primary {
  background: #00e5ff;
  color: #0a0f14;
  border-color: #00e5ff;
  font-weight: 600;
}

.nav-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.session-banner {
  padding: 1rem;
  border-radius: 6px;
  border: 1px solid rgba(0, 229, 255, 0.3);
}

.session-banner.error {
  border-color: #ff5252;
  color: #ff8a80;
}

.session-banner.locked {
  border-color: #ffb74d;
}

.session-shell.no-select {
  user-select: none;
  -webkit-user-select: none;
}

.session-shell.no-select input,
.session-shell.no-select textarea,
.session-shell.no-select math-field {
  user-select: text;
  -webkit-user-select: text;
}

.session-banner.warning {
  border-color: #ffb74d;
  background: rgba(255, 183, 77, 0.12);
  color: #ffe0b2;
}

.review-panel {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  padding: 1.5rem;
  border: 1px solid rgba(0, 229, 255, 0.25);
  border-radius: 8px;
}

.review-panel h2 {
  margin: 0;
  font-size: 1.35rem;
}

.review-subtitle {
  margin: -0.5rem 0 0;
  font-size: 0.9rem;
  opacity: 0.8;
}

.review-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.review-row {
  margin: 0;
  padding: 0;
}

.review-item-btn {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  border: 1px solid rgba(0, 229, 255, 0.3);
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font-family: inherit;
  font-size: 0.95rem;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.review-item-btn:hover {
  border-color: #00e5ff;
  background: rgba(0, 229, 255, 0.08);
}

.review-status {
  font-size: 0.82rem;
  opacity: 0.8;
}
</style>
