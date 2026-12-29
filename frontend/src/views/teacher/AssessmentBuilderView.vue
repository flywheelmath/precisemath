<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  createAssessment,
  createBuilderItem,
  listBuilderItems,
  translateText,
  type BuilderItemDTO,
} from '@/services/engineApi'

const INTERACTION_TYPES = [
  { value: 'multiple_choice', label: 'Multiple Choice', defaultStrategy: 'exact' },
  { value: 'select_all', label: 'Select All That Apply', defaultStrategy: 'exact_set' },
  { value: 'numerical', label: 'Numerical Input', defaultStrategy: 'numeric' },
  { value: 'constructed_response', label: 'Constructed Response', defaultStrategy: 'manual' },
] as const

interface ChoiceDraft {
  id: string
  en: string
  es: string
  isCorrect: boolean
}

interface DraftAssessmentItem {
  item: BuilderItemDTO
  interaction_type: string
  scoring_strategy: string
  max_points: number
  calculator_enabled: boolean
}

const router = useRouter()

// Existing item bank
const bankItems = ref<BuilderItemDTO[]>([])
const loadingBank = ref(false)
const bankError = ref('')

// New prompt draft
const promptForm = reactive({
  stimulusEn: '',
  stimulusEs: '',
  en: '',
  es: '',
  mode: 'multiple_choice' as string,
  correctNumeric: '',
})
const choices = ref<ChoiceDraft[]>([
  { id: 'A', en: '', es: '', isCorrect: true },
  { id: 'B', en: '', es: '', isCorrect: false },
])
const savingItem = ref(false)
const itemError = ref('')

// Assessment draft
const assessmentForm = reactive({
  titleEn: '',
  titleEs: '',
  force_fullscreen: true,
  lock_on_exit: true,
  time_limit_minutes: '' as string | number,
})
const selectedItems = ref<DraftAssessmentItem[]>([])
const savingAssessment = ref(false)
const assessmentError = ref('')
const assessmentSuccess = ref('')

function addChoice(): void {
  const nextChar = String.fromCharCode(65 + choices.value.length)
  choices.value.push({ id: nextChar, en: '', es: '', isCorrect: false })
}

function removeChoice(idx: number): void {
  choices.value.splice(idx, 1)
}

function defaultStrategyFor(mode: string): string {
  return INTERACTION_TYPES.find((t) => t.value === mode)?.defaultStrategy ?? 'exact'
}

function previewText(prompt: { en?: string; es?: string } | string): string {
  if (typeof prompt === 'string') return prompt
  return prompt?.en || prompt?.es || '(Untitled item)'
}

async function loadBank(): Promise<void> {
  loadingBank.value = true
  bankError.value = ''
  try {
    bankItems.value = await listBuilderItems()
  } catch (err: any) {
    bankError.value = err?.response?.data?.detail ?? 'Could not load item bank.'
  } finally {
    loadingBank.value = false
  }
}

async function handleCreateItem(): Promise<void> {
  await autoFillSpanish()
  itemError.value = ''
  if (!promptForm.en.trim()) {
    itemError.value = 'English prompt is required.'
    return
  }

  let options: { id: string; text: { en: string; es: string } }[] = []
  let correctResponse: Record<string, unknown> = {}

  if (promptForm.mode === 'multiple_choice' || promptForm.mode === 'select_all') {
    options = choices.value
      .filter((c) => c.en.trim() || c.es.trim())
      .map((c) => ({
        id: c.id,
        text: { en: c.en.trim(), es: c.es.trim() },
      }))
    const correctIds = choices.value.filter((c) => c.isCorrect).map((c) => c.id)
    if (correctIds.length === 0) {
      itemError.value = 'Select at least one correct choice.'
      return
    }
    correctResponse =
      promptForm.mode === 'multiple_choice'
        ? { choice_id: correctIds[0] }
        : { choice_ids: correctIds }
  } else if (promptForm.mode === 'numerical') {
    const val = Number(promptForm.correctNumeric)
    if (promptForm.correctNumeric.trim() === '' || !Number.isFinite(val)) {
      itemError.value = 'Enter a valid numeric answer.'
      return
    }
    correctResponse = { value: val }
  }

  const stimulus: { en?: string; es?: string } = {}
  if (promptForm.stimulusEn.trim()) stimulus.en = promptForm.stimulusEn.trim()
  if (promptForm.stimulusEs.trim()) stimulus.es = promptForm.stimulusEs.trim()

  savingItem.value = true
  try {
    const created = await createBuilderItem({
      stimulus,
      prompt: { en: promptForm.en.trim(), es: promptForm.es.trim() },
      supported_modes: [promptForm.mode],
      options,
      correct_response: correctResponse,
    })
    bankItems.value.unshift(created)
    addItemToAssessment(created)

    // Reset form
    promptForm.stimulusEn = ''
    promptForm.stimulusEs = ''
    promptForm.en = ''
    promptForm.es = ''
    promptForm.correctNumeric = ''
    choices.value = [
      { id: 'A', en: '', es: '', isCorrect: true },
      { id: 'B', en: '', es: '', isCorrect: false },
    ]
  } catch (err: any) {
    itemError.value = err?.response?.data?.detail ?? 'Failed to save item.'
  } finally {
    savingItem.value = false
  }
}

function addItemToAssessment(item: BuilderItemDTO): void {
  const mode = item.supported_modes?.[0] ?? 'multiple_choice'
  selectedItems.value.push({
    item,
    interaction_type: mode,
    scoring_strategy: defaultStrategyFor(mode),
    max_points: mode === 'constructed_response' ? 2 : 1,
    calculator_enabled: true,
  })
}

function moveItem(index: number, delta: -1 | 1): void {
  const target = index + delta
  if (target < 0 || target >= selectedItems.value.length) return
  const arr = selectedItems.value
  ;[arr[index], arr[target]] = [arr[target]!, arr[index]!]
}

function removeSelected(index: number): void {
  selectedItems.value.splice(index, 1)
}

async function handleCreateAssessment(): Promise<void> {
  assessmentError.value = ''
  assessmentSuccess.value = ''

  if (!assessmentForm.titleEn.trim()) {
    assessmentError.value = 'Assessment title (EN) is required.'
    return
  }
  if (selectedItems.value.length === 0) {
    assessmentError.value = 'Add at least one item to the assessment.'
    return
  }

  const mins = Number(assessmentForm.time_limit_minutes)
  const timeLimitSeconds =
    assessmentForm.time_limit_minutes !== '' && Number.isFinite(mins) && mins > 0
      ? Math.round(mins * 60)
      : null

  savingAssessment.value = true
  try {
    const created = await createAssessment({
      title: {
        en: assessmentForm.titleEn.trim(),
        es: assessmentForm.titleEs.trim(),
      },
      force_fullscreen: assessmentForm.force_fullscreen,
      lock_on_exit: assessmentForm.lock_on_exit,
      time_limit_seconds: timeLimitSeconds,
      items: selectedItems.value.map((entry) => ({
        item_id: entry.item.id,
        interaction_type: entry.interaction_type,
        scoring_strategy: entry.scoring_strategy,
        max_points: Number(entry.max_points) || 1,
        calculator_enabled: entry.calculator_enabled,
      })),
    })
    assessmentSuccess.value = `Created "${created.title.en}" (${created.item_count} items).`
    await router.push({ name: 'assessment-proctor', params: { assessmentId: created.id } })
  } catch (err: any) {
    assessmentError.value = err?.response?.data?.detail ?? 'Failed to create assessment.'
  } finally {
    savingAssessment.value = false
  }
}

const translating = ref(false)

async function autoFillSpanish(): Promise<void> {
  itemError.value = ''
  translating.value = true
  try {
    if (promptForm.stimulusEn.trim() && !promptForm.stimulusEs.trim()) {
      promptForm.stimulusEs = await translateText(promptForm.stimulusEn)
    }
    if (promptForm.en.trim() && !promptForm.es.trim()) {
      promptForm.es = await translateText(promptForm.en)
    }
    if (promptForm.mode === 'multiple_choice' || promptForm.mode === 'select_all') {
      for (const c of choices.value) {
        if (c.en.trim() && !c.es.trim()) {
          c.es = await translateText(c.en)
        }
      }
    }
  } catch (err: any) {
    itemError.value = err?.response?.data?.detail ?? 'Auto-translation failed.'
  } finally {
    translating.value = false
  }
}

onMounted(() => {
  void loadBank()
})
</script>

<template>
  <main class="builder-shell">
    <header class="builder-header">
      <h1>Assessment Builder</h1>
      <button type="button" class="nav-btn" @click="router.push({ name: 'assessments' })">
        Back to Assessments
      </button>
    </header>

    <div class="builder-grid">
      <!-- Left: Create new bilingual prompt -->
      <section class="panel">
        <h2>1. New Bilingual Prompt</h2>

        <label class="field">
          <span>Stimulus (EN, optional)</span>
          <textarea
            v-model="promptForm.stimulusEn"
            rows="2"
            placeholder="Shared context, table, or reading passage…"
          />
        </label>

        <label class="field">
          <span>Stimulus (ES, optional)</span>
          <textarea
            v-model="promptForm.stimulusEs"
            rows="2"
            placeholder="Contexto compartido, tabla o pasaje…"
          />
        </label>

        <label class="field">
          <span>Prompt (EN)</span>
          <textarea v-model="promptForm.en" rows="3" placeholder="Solve for x: 2x + 3 = 11" />
        </label>

        <label class="field">
          <span>Prompt (ES)</span>
          <textarea v-model="promptForm.es" rows="3" placeholder="Resuelve para x: 2x + 3 = 11" />
        </label>
        <button
          type="button"
          class="nav-btn small"
          :disabled="translating || (!promptForm.en.trim() && !promptForm.stimulusEn.trim())"
          @click="autoFillSpanish"
        >
          {{ translating ? 'Translating…' : 'Auto-fill ES' }}
        </button>

        <label class="field">
          <span>Interaction Type</span>
          <select v-model="promptForm.mode">
            <option v-for="t in INTERACTION_TYPES" :key="t.value" :value="t.value">
              {{ t.label }}
            </option>
          </select>
        </label>

        <div
          v-if="promptForm.mode === 'multiple_choice' || promptForm.mode === 'select_all'"
          class="choices-block"
        >
          <div class="choices-header">
            <span>Choices</span>
            <button type="button" class="nav-btn small" @click="addChoice">+ Choice</button>
          </div>
          <div v-for="(c, idx) in choices" :key="c.id" class="choice-row">
            <input
              v-model="c.isCorrect"
              type="checkbox"
              :title="'Mark ' + c.id + ' as correct'"
            />
            <span class="choice-id">{{ c.id }}</span>
            <input v-model="c.en" type="text" placeholder="EN text" />
            <input v-model="c.es" type="text" placeholder="ES text" />
            <button
              v-if="choices.length > 2"
              type="button"
              class="nav-btn small"
              @click="removeChoice(idx)"
            >
              ×
            </button>
          </div>
        </div>

        <label v-else-if="promptForm.mode === 'numerical'" class="field">
          <span>Correct Numeric Answer</span>
          <input v-model="promptForm.correctNumeric" type="number" step="any" />
        </label>

        <p v-if="itemError" class="msg error">{{ itemError }}</p>

        <button
          type="button"
          class="nav-btn primary"
          :disabled="savingItem"
          @click="handleCreateItem"
        >
          {{ savingItem ? 'Saving…' : 'Save Item & Add to Assessment' }}
        </button>

        <hr class="divider" />

        <h3>Item Bank</h3>
        <p v-if="loadingBank" class="muted">Loading…</p>
        <p v-else-if="bankError" class="msg error">{{ bankError }}</p>
        <ul v-else class="bank-list">
          <li v-for="item in bankItems" :key="item.id" class="bank-row">
            <span class="bank-prompt">{{ previewText(item.prompt) }}</span>
            <button type="button" class="nav-btn small" @click="addItemToAssessment(item)">
              + Add
            </button>
          </li>
        </ul>
      </section>

      <!-- Right: Assemble assessment & policy -->
      <section class="panel">
        <h2>2. Assessment Settings &amp; Items</h2>

        <label class="field">
          <span>Title (EN)</span>
          <input v-model="assessmentForm.titleEn" type="text" placeholder="Algebra 1 — Unit 3 Quiz" />
        </label>

        <label class="field">
          <span>Title (ES)</span>
          <input v-model="assessmentForm.titleEs" type="text" placeholder="Álgebra 1 — Prueba Unidad 3" />
        </label>

        <div class="policy-row">
          <label class="check">
            <input v-model="assessmentForm.force_fullscreen" type="checkbox" />
            <span>Force fullscreen</span>
          </label>
          <label class="check">
            <input v-model="assessmentForm.lock_on_exit" type="checkbox" />
            <span>Lock on exit</span>
          </label>
          <label class="field inline">
            <span>Time limit (min)</span>
            <input v-model="assessmentForm.time_limit_minutes" type="number" min="0" placeholder="Optional" />
          </label>
        </div>

        <h3>Selected Items ({{ selectedItems.length }})</h3>
        <p v-if="selectedItems.length === 0" class="muted">
          Create a prompt on the left or add one from the Item Bank.
        </p>

        <ul v-else class="selected-list">
          <li v-for="(entry, idx) in selectedItems" :key="`${entry.item.id}-${idx}`" class="selected-card">
            <div class="selected-top">
              <strong>Q{{ idx + 1 }}.</strong>
              <span class="selected-prompt">{{ previewText(entry.item.prompt) }}</span>
              <div class="row-actions">
                <button type="button" class="nav-btn small" :disabled="idx === 0" @click="moveItem(idx, -1)">
                  ↑
                </button>
                <button
                  type="button"
                  class="nav-btn small"
                  :disabled="idx === selectedItems.length - 1"
                  @click="moveItem(idx, 1)"
                >
                  ↓
                </button>
                <button type="button" class="nav-btn small" @click="removeSelected(idx)">×</button>
              </div>
            </div>

            <div class="selected-controls">
              <label class="field compact">
                <span>Type</span>
                <select
                  v-model="entry.interaction_type"
                  @change="entry.scoring_strategy = defaultStrategyFor(entry.interaction_type)"
                >
                  <option v-for="t in INTERACTION_TYPES" :key="t.value" :value="t.value">
                    {{ t.label }}
                  </option>
                </select>
              </label>

              <label class="field compact">
                <span>Max Points</span>
                <input v-model.number="entry.max_points" type="number" min="0" step="0.5" />
              </label>

              <label class="check">
                <input v-model="entry.calculator_enabled" type="checkbox" />
                <span>Calculator</span>
              </label>
            </div>
          </li>
        </ul>

        <p v-if="assessmentError" class="msg error">{{ assessmentError }}</p>
        <p v-if="assessmentSuccess" class="msg ok">{{ assessmentSuccess }}</p>

        <button
          type="button"
          class="nav-btn primary"
          :disabled="savingAssessment"
          @click="handleCreateAssessment"
        >
          {{ savingAssessment ? 'Creating…' : 'Create Assessment' }}
        </button>
      </section>
    </div>
  </main>
</template>

<style scoped>
.builder-shell {
  max-width: 74rem;
  margin: 0 auto;
  padding: 1.5rem 1rem 3rem;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.builder-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.builder-header h1 {
  margin: 0;
  font-size: 1.5rem;
}

.builder-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(22rem, 1fr));
  gap: 1.25rem;
  align-items: start;
}

.panel {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  padding: 1.25rem;
  border: 1px solid rgba(0, 229, 255, 0.25);
  border-radius: 8px;
}

.panel h2,
.panel h3 {
  margin: 0;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  font-size: 0.85rem;
}

.field.inline {
  flex-direction: row;
  align-items: center;
  gap: 0.5rem;
}

.field.compact {
  min-width: 7rem;
}

.field input,
.field textarea,
.field select,
.choice-row input[type='text'] {
  padding: 0.45rem 0.6rem;
  border: 1px solid rgba(0, 229, 255, 0.3);
  border-radius: 5px;
  background: transparent;
  color: inherit;
  font: inherit;
}

.choices-block {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.choices-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.85rem;
}

.choice-row {
  display: grid;
  grid-template-columns: auto 1.2rem 1fr 1fr auto;
  gap: 0.4rem;
  align-items: center;
}

.choice-id {
  font-weight: 600;
  font-size: 0.85rem;
}

.policy-row {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  align-items: center;
  font-size: 0.85rem;
}

.check {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  cursor: pointer;
}

.divider {
  border: none;
  border-top: 1px solid rgba(0, 229, 255, 0.18);
  margin: 0.5rem 0;
}

.bank-list,
.selected-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.bank-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.6rem;
  padding: 0.45rem 0.6rem;
  border: 1px solid rgba(0, 229, 255, 0.2);
  border-radius: 6px;
}

.bank-prompt,
.selected-prompt {
  flex: 1;
  font-size: 0.9rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.selected-card {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.75rem;
  border: 1px solid rgba(0, 229, 255, 0.25);
  border-radius: 6px;
}

.selected-top {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.row-actions {
  display: flex;
  gap: 0.25rem;
}

.selected-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 0.85rem;
  align-items: flex-end;
}

.nav-btn {
  padding: 0.55rem 1rem;
  border: 1px solid rgba(0, 229, 255, 0.4);
  border-radius: 6px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.nav-btn.small {
  padding: 0.2rem 0.5rem;
  font-size: 0.8rem;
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

.muted {
  opacity: 0.7;
  font-size: 0.88rem;
  margin: 0;
}

.msg {
  margin: 0;
  font-size: 0.88rem;
}

.msg.error {
  color: #ff8a80;
}

.msg.ok {
  color: #80e27e;
}
</style>
