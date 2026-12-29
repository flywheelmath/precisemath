<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  createAssessment,
  createBuilderItem,
  listBuilderItems,
  translateText,
  type BuilderItemDTO,
} from '@/services/engineApi'
import ItemPreviewModal, { type PreviewableItem } from '@/components/builder/ItemPreviewModal.vue'
import AssessmentPreviewModal from '@/components/builder/AssessmentPreviewModal.vue'

const INTERACTION_TYPES = [
  { value: 'multiple_choice', label: 'Multiple Choice', defaultStrategy: 'exact' },
  { value: 'select_all', label: 'Select All That Apply', defaultStrategy: 'exact_set' },
  { value: 'numerical', label: 'Numerical Input', defaultStrategy: 'numeric' },
  { value: 'constructed_response', label: 'Constructed Response', defaultStrategy: 'manual' },
] as const


const previewItem = ref<PreviewableItem | null>(null)
const showAssessmentPreview = ref(false)

function toPreviewable(item: BuilderItemDTO, interactionType?: string): PreviewableItem {
  return {
    id: item.id,
    interaction_type: interactionType ?? item.supported_modes?.[0] ?? 'multiple_choice',
    stimulus: item.stimulus as Record<string, string> | undefined,
    prompt: item.prompt as Record<string, string>,
    options: (item.options ?? []).map((opt: any) => ({
      id: opt.id,
      text: opt.text,
      label: opt.label ?? opt.text,
    })),
  }
}

const previewableAssessmentItems = computed<PreviewableItem[]>(() =>
  selectedItems.value.map((entry) => toPreviewable(entry.item, entry.interaction_type)),
)

export type CalculatorType = 'four_function' | 'scientific' | 'graphing'

const CALCULATOR_OPTIONS: { value: CalculatorType; label: string }[] = [
  { value: 'four_function', label: 'Basic (4-Function)' },
  { value: 'scientific', label: 'Scientific' },
  { value: 'graphing', label: 'Graphing' },
]

// Assessment-level default
const defaultCalculators = ref<CalculatorType[]>(['graphing'])

function toggleCalcInList(list: CalculatorType[], calc: CalculatorType): void {
  const idx = list.indexOf(calc)
  if (idx === -1) {
    list.push(calc)
  } else {
    list.splice(idx, 1)
  }
}

function applyDefaultCalculatorsToAll(): void {
  for (const item of selectedItems.value) {
    item.calculators = [...defaultCalculators.value]
  }
}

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
  calculators: CalculatorType[]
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
    calculators: [...defaultCalculators.value],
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
      default_calculators: [...defaultCalculators.value],
      items: selectedItems.value.map((entry) => ({
        item_id: entry.item.id,
        interaction_type: entry.interaction_type,
        scoring_strategy: entry.scoring_strategy,
        max_points: Number(entry.max_points) || 1,
        calculators: [...entry.calculators],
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
  <main class="pm-shell">
    <header class="builder-header">
      <h1>Assessment Builder</h1>
      <button type="button" class="pm-btn" @click="router.push({ name: 'assessments' })">
        Back to Assessments
      </button>
      <button
        type="button"
        class="pm-btn"
        :disabled="selectedItems.length === 0"
        @click="showAssessmentPreview = true"
      >
        Preview Assessment
      </button>
    </header>

    <div class="builder-grid">
      <!-- Left: Create new bilingual prompt -->
      <section class="pm-panel">
        <h2 class="panel-heading">1. New Bilingual Prompt</h2>

        <label class="pm-field">
          <span>Stimulus (EN, optional)</span>
          <textarea
            v-model="promptForm.stimulusEn"
            rows="2"
            placeholder="Shared context, table, or reading passage…"
          />
        </label>

        <label class="pm-field">
          <span>Stimulus (ES, optional)</span>
          <textarea
            v-model="promptForm.stimulusEs"
            rows="2"
            placeholder="Contexto compartido, tabla o pasaje…"
          />
        </label>

        <label class="pm-field">
          <span>Prompt (EN)</span>
          <textarea v-model="promptForm.en" rows="3" placeholder="Solve for x: 2x + 3 = 11" />
        </label>

        <label class="pm-field">
          <span>Prompt (ES)</span>
          <textarea v-model="promptForm.es" rows="3" placeholder="Resuelve para x: 2x + 3 = 11" />
        </label>

        <button
          type="button"
          class="pm-btn small"
          :disabled="translating || (!promptForm.en.trim() && !promptForm.stimulusEn.trim())"
          @click="autoFillSpanish"
        >
          {{ translating ? 'Translating…' : 'Auto-fill ES' }}
        </button>

        <label class="pm-field">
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
            <button type="button" class="pm-btn small" @click="addChoice">+ Choice</button>
          </div>
          <div v-for="(c, idx) in choices" :key="c.id" class="choice-row">
            <div class="choice-meta">
              <input
                v-model="c.isCorrect"
                type="checkbox"
                :title="'Mark ' + c.id + ' as correct'"
              />
              <span class="choice-id">{{ c.id }}</span>
            </div>
            <input v-model="c.en" class="pm-input" type="text" placeholder="EN text" />
            <input v-model="c.es" class="pm-input" type="text" placeholder="ES text" />
            <button
              v-if="choices.length > 2"
              type="button"
              class="pm-btn small choice-remove"
              @click="removeChoice(idx)"
            >
              ×
            </button>
          </div>
        </div>

        <label v-else-if="promptForm.mode === 'numerical'" class="pm-field">
          <span>Correct Numeric Answer</span>
          <input v-model="promptForm.correctNumeric" type="number" step="any" />
        </label>

        <p v-if="itemError" class="pm-msg error">{{ itemError }}</p>

        <button
          type="button"
          class="pm-btn primary"
          :disabled="savingItem"
          @click="handleCreateItem"
        >
          {{ savingItem ? 'Saving…' : 'Save Item & Add to Assessment' }}
        </button>

        <hr class="pm-divider" />

        <h3 class="panel-heading">Item Bank</h3>
        <p v-if="loadingBank" class="pm-muted">Loading…</p>
        <p v-else-if="bankError" class="pm-msg error">{{ bankError }}</p>
        <ul v-else class="bank-list">
          <li v-for="item in bankItems" :key="item.id" class="bank-row">
            <span class="bank-prompt">{{ previewText(item.prompt) }}</span>
            <button type="button" class="pm-btn small" @click="addItemToAssessment(item)">
              + Add
            </button>
            <button type="button" class="pm-btn small" @click="previewItem = toPreviewable(item)">
              Preview
            </button>
          </li>
        </ul>
      </section>

      <!-- Right: Assemble assessment & policy -->
      <section class="pm-panel">
        <h2 class="panel-heading">2. Assessment Settings &amp; Items</h2>

        <label class="pm-field">
          <span>Title (EN)</span>
          <input v-model="assessmentForm.titleEn" type="text" placeholder="Algebra 1 — Unit 3 Quiz" />
        </label>

        <label class="pm-field">
          <span>Title (ES)</span>
          <input v-model="assessmentForm.titleEs" type="text" placeholder="Álgebra 1 — Prueba Unidad 3" />
        </label>

        <div class="policy-row">
          <label class="pm-check">
            <input v-model="assessmentForm.force_fullscreen" type="checkbox" />
            <span>Force fullscreen</span>
          </label>
          <label class="pm-check">
            <input v-model="assessmentForm.lock_on_exit" type="checkbox" />
            <span>Lock on exit</span>
          </label>
          <label class="pm-field inline time-limit">
            <span>Time limit (min)</span>
            <input
              v-model="assessmentForm.time_limit_minutes"
              type="number"
              min="0"
              placeholder="Optional"
            />
          </label>
        </div>

        <fieldset class="calc-fieldset">
          <legend>Default Calculators</legend>
          <div class="calc-checkbox-row">
            <label
              v-for="opt in CALCULATOR_OPTIONS"
              :key="opt.value"
              class="calc-checkbox"
            >
              <input
                type="checkbox"
                :checked="defaultCalculators.includes(opt.value)"
                @change="toggleCalcInList(defaultCalculators, opt.value)"
              />
              <span>{{ opt.label }}</span>
            </label>
            <button
              v-if="selectedItems.length"
              type="button"
              class="pm-btn small apply-all-btn"
              @click="applyDefaultCalculatorsToAll"
            >
              Apply to all items
            </button>
          </div>
        </fieldset>

        <h3 class="panel-heading">Selected Items ({{ selectedItems.length }})</h3>
        <p v-if="selectedItems.length === 0" class="pm-muted">
          Create a prompt on the left or add one from the Item Bank.
        </p>

        <ul v-else class="selected-list">
          <li
            v-for="(entry, idx) in selectedItems"
            :key="`${entry.item.id}-${idx}`"
            class="selected-card"
          >
            <div class="selected-top">
              <strong>Q{{ idx + 1 }}.</strong>
              <span class="selected-prompt">{{ previewText(entry.item.prompt) }}</span>
              <div class="row-actions">
                <button
                  type="button"
                  class="pm-btn small"
                  @click="previewItem = toPreviewable(entry.item, entry.interaction_type)"
                >
                  Preview
                </button>
                <button
                  type="button"
                  class="pm-btn small"
                  :disabled="idx === 0"
                  @click="moveItem(idx, -1)"
                >
                  ↑
                </button>
                <button
                  type="button"
                  class="pm-btn small"
                  :disabled="idx === selectedItems.length - 1"
                  @click="moveItem(idx, 1)"
                >
                  ↓
                </button>
                <button type="button" class="pm-btn small" @click="removeSelected(idx)">×</button>
              </div>
            </div>

            <div class="selected-controls">
              <label class="pm-field compact">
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

              <label class="pm-field compact">
                <span>Max Points</span>
                <input v-model.number="entry.max_points" type="number" min="0" step="0.5" />
              </label>
            </div>

            <div class="item-calc-row">
              <span class="item-calc-label">Calculators:</span>
              <label
                v-for="opt in CALCULATOR_OPTIONS"
                :key="opt.value"
                class="calc-checkbox compact"
              >
                <input
                  type="checkbox"
                  :checked="entry.calculators.includes(opt.value)"
                  @change="toggleCalcInList(entry.calculators, opt.value)"
                />
                <span>{{ opt.label }}</span>
              </label>
            </div>
          </li>
        </ul>

        <p v-if="assessmentError" class="pm-msg error">{{ assessmentError }}</p>
        <p v-if="assessmentSuccess" class="pm-msg ok">{{ assessmentSuccess }}</p>

        <button
          type="button"
          class="pm-btn primary"
          :disabled="savingAssessment"
          @click="handleCreateAssessment"
        >
          {{ savingAssessment ? 'Creating…' : 'Create Assessment' }}
        </button>
      </section>
    </div>
    <ItemPreviewModal
      :open="previewItem !== null"
      :item="previewItem"
      @close="previewItem = null"
    />
    <AssessmentPreviewModal
      :open="showAssessmentPreview"
      :title="assessmentForm.titleEn || 'Assessment Preview'"
      :items="previewableAssessmentItems"
      @close="showAssessmentPreview = false"
    />
  </main>
</template>

<style scoped>
.builder-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.builder-header h1 {
  margin: 0;
  font-size: 1.5rem;
}

.builder-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
  gap: 1.25rem;
  align-items: start;
}

.panel-heading {
  margin: 0;
}

.time-limit input {
  width: 6.5rem;
}

.choices-block {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.choices-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.85rem;
}

.choice-row {
  min-width: 0;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) minmax(0, 1fr) auto;
  gap: 0.4rem;
  align-items: center;
}

.choice-meta {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}

.choice-id {
  font-weight: 600;
  font-size: 0.85rem;
  min-width: 0.9rem;
}

@media (max-width: 560px) {
  .choice-row {
    grid-template-columns: 1fr auto;
    grid-template-areas:
      'meta remove'
      'en en'
      'es es';
    padding: 0.5rem;
    border: 1px solid var(--pm-border-subtle);
    border-radius: var(--pm-radius);
  }

  .choice-meta {
    grid-area: meta;
  }

  .choice-remove {
    grid-area: remove;
  }

  .choice-row .pm-input:nth-of-type(1) {
    grid-area: en;
  }

  .choice-row .pm-input:nth-of-type(2) {
    grid-area: es;
  }
}

.policy-row {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  align-items: center;
  font-size: 0.85rem;
}

.calc-fieldset {
  min-width: 0;
  border: 1px solid var(--pm-border);
  border-radius: var(--pm-radius);
  padding: 0.6rem 0.85rem;
}

.calc-fieldset legend {
  font-size: 0.82rem;
  color: var(--pm-accent);
  padding: 0 0.35rem;
}

.calc-checkbox-row,
.item-calc-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}

.calc-checkbox {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.88rem;
  cursor: pointer;
}

.calc-checkbox.compact {
  font-size: 0.8rem;
}

.item-calc-label {
  font-size: 0.78rem;
  opacity: 0.75;
}

.apply-all-btn {
  margin-left: auto;
  color: var(--pm-accent);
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
  border: 1px solid var(--pm-border-subtle);
  border-radius: var(--pm-radius);
}

.bank-prompt,
.selected-prompt {
  flex: 1;
  min-width: 0;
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
  border: 1px solid var(--pm-border);
  border-radius: var(--pm-radius);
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
</style>
