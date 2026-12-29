<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { createBuilderItem, translateText } from '@/services/engineApi'
import ItemPreviewModal, {
  type PreviewableItem,
} from '@/components/builder/ItemPreviewModal.vue'

interface ChoiceDraft {
  id: string
  en: string
  es: string
  isCorrect: boolean
}

interface BatchItemDraft {
  localId: string
  stimulusEn: string
  stimulusEs: string
  en: string
  es: string
  mode: string
  correctNumeric: string
  choices: ChoiceDraft[]
  status: 'draft' | 'saved' | 'error'
  error?: string
}

const INTERACTION_TYPES = [
  { value: 'multiple_choice', label: 'Multiple Choice' },
  { value: 'select_all', label: 'Select All That Apply' },
  { value: 'numerical', label: 'Numerical Input' },
  { value: 'constructed_response', label: 'Constructed Response' },
] as const

const router = useRouter()

function makeEmptyDraft(): BatchItemDraft {
  return {
    localId: crypto.randomUUID(),
    stimulusEn: '',
    stimulusEs: '',
    en: '',
    es: '',
    mode: 'multiple_choice',
    correctNumeric: '',
    choices: [
      { id: 'A', en: '', es: '', isCorrect: true },
      { id: 'B', en: '', es: '', isCorrect: false },
    ],
    status: 'draft',
  }
}

const drafts = ref<BatchItemDraft[]>([makeEmptyDraft()])
const isSavingAll = ref(false)
const previewItem = ref<PreviewableItem | null>(null)

function addDraft(): void {
  drafts.value.push(makeEmptyDraft())
}

function removeDraft(idx: number): void {
  if (drafts.value.length > 1) {
    drafts.value.splice(idx, 1)
  }
}

function addChoice(draft: BatchItemDraft): void {
  const nextChar = String.fromCharCode(65 + draft.choices.length)
  draft.choices.push({ id: nextChar, en: '', es: '', isCorrect: false })
}

function removeChoice(draft: BatchItemDraft, idx: number): void {
  draft.choices.splice(idx, 1)
}

function openPreview(draft: BatchItemDraft): void {
  const stimulus: Record<string, string> = {}
  if (draft.stimulusEn.trim()) stimulus.en = draft.stimulusEn.trim()
  if (draft.stimulusEs.trim()) stimulus.es = draft.stimulusEs.trim()

  previewItem.value = {
    id: draft.localId,
    interaction_type: draft.mode,
    stimulus,
    prompt: { en: draft.en.trim(), es: draft.es.trim() },
    options:
      draft.mode === 'multiple_choice' || draft.mode === 'select_all'
        ? draft.choices
            .filter((c) => c.en.trim() || c.es.trim())
            .map((c) => ({
              id: c.id,
              text: { en: c.en.trim(), es: c.es.trim() },
              label: { en: c.en.trim(), es: c.es.trim() },
            }))
        : [],
  }
}

async function autoFillSpanish(draft: BatchItemDraft): Promise<void> {
  if (draft.stimulusEn.trim() && !draft.stimulusEs.trim()) {
    draft.stimulusEs = await translateText(draft.stimulusEn)
  }
  if (draft.en.trim() && !draft.es.trim()) {
    draft.es = await translateText(draft.en)
  }
  if (draft.mode === 'multiple_choice' || draft.mode === 'select_all') {
    for (const c of draft.choices) {
      if (c.en.trim() && !c.es.trim()) {
        c.es = await translateText(c.en)
      }
    }
  }
}

async function saveSingle(draft: BatchItemDraft): Promise<void> {
  draft.error = ''
  if (!draft.en.trim()) {
    draft.status = 'error'
    draft.error = 'English prompt is required.'
    return
  }

  let options: { id: string; text: { en: string; es: string } }[] = []
  let correctResponse: Record<string, unknown> = {}

  if (draft.mode === 'multiple_choice' || draft.mode === 'select_all') {
    options = draft.choices
      .filter((c) => c.en.trim() || c.es.trim())
      .map((c) => ({
        id: c.id,
        text: { en: c.en.trim(), es: c.es.trim() },
      }))
    const correctIds = draft.choices.filter((c) => c.isCorrect).map((c) => c.id)
    if (correctIds.length === 0) {
      draft.status = 'error'
      draft.error = 'Select at least one correct choice.'
      return
    }
    correctResponse =
      draft.mode === 'multiple_choice'
        ? { choice_id: correctIds[0] }
        : { choice_ids: correctIds }
  } else if (draft.mode === 'numerical') {
    const val = Number(draft.correctNumeric)
    if (draft.correctNumeric.trim() === '' || !Number.isFinite(val)) {
      draft.status = 'error'
      draft.error = 'Enter a valid numeric answer.'
      return
    }
    correctResponse = { value: val }
  }

  try {
    await autoFillSpanish(draft)
    const stimulus: { en?: string; es?: string } = {}
    if (draft.stimulusEn.trim()) stimulus.en = draft.stimulusEn.trim()
    if (draft.stimulusEs.trim()) stimulus.es = draft.stimulusEs.trim()

    await createBuilderItem({
      stimulus,
      prompt: { en: draft.en.trim(), es: draft.es.trim() },
      supported_modes: [draft.mode],
      options,
      correct_response: correctResponse,
    })
    draft.status = 'saved'
  } catch (err: any) {
    draft.status = 'error'
    draft.error = err?.response?.data?.detail ?? 'Failed to save item.'
  }
}

async function saveAll(): Promise<void> {
  isSavingAll.value = true
  try {
    for (const draft of drafts.value) {
      if (draft.status !== 'saved') {
        await saveSingle(draft)
      }
    }
  } finally {
    isSavingAll.value = false
  }
}
</script>

<template>
  <main class="pm-shell">
    <header class="builder-header">
      <h1>Item Builder (Batch)</h1>
      <div class="header-actions">
        <button type="button" class="pm-btn" @click="addDraft">+ Add Item Draft</button>
        <button
          type="button"
          class="pm-btn primary"
          :disabled="isSavingAll"
          @click="saveAll"
        >
          {{ isSavingAll ? 'Saving…' : 'Save All Drafts' }}
        </button>
        <button type="button" class="pm-btn" @click="router.push({ name: 'assessments' })">
          Back
        </button>
      </div>
    </header>

    <section class="drafts-list">
      <article
        v-for="(draft, idx) in drafts"
        :key="draft.localId"
        class="pm-card draft-card"
        :class="{ saved: draft.status === 'saved' }"
      >
        <header class="draft-head">
          <div class="draft-title">
            <strong>Item {{ idx + 1 }}</strong>
            <span v-if="draft.status === 'saved'" class="pm-badge high">Saved</span>
            <span v-else-if="draft.status === 'error'" class="pm-badge low">Error</span>
          </div>
          <div class="header-actions">
            <button type="button" class="pm-btn small" @click="openPreview(draft)">
              Preview
            </button>
            <button
              v-if="drafts.length > 1"
              type="button"
              class="pm-btn small danger"
              @click="removeDraft(idx)"
            >
              Remove
            </button>
          </div>
        </header>

        <div class="draft-grid">
          <label class="pm-field">
            <span>Stimulus (EN, optional)</span>
            <textarea v-model="draft.stimulusEn" rows="2" />
          </label>
          <label class="pm-field">
            <span>Stimulus (ES, optional)</span>
            <textarea v-model="draft.stimulusEs" rows="2" />
          </label>
          <label class="pm-field">
            <span>Prompt (EN)</span>
            <textarea v-model="draft.en" rows="2" placeholder="Solve for x: 2x + 3 = 11" />
          </label>
          <label class="pm-field">
            <span>Prompt (ES)</span>
            <textarea v-model="draft.es" rows="2" placeholder="Resuelve para x: 2x + 3 = 11" />
          </label>
        </div>

        <label class="pm-field mode-field">
          <span>Interaction Type</span>
          <select v-model="draft.mode">
            <option v-for="t in INTERACTION_TYPES" :key="t.value" :value="t.value">
              {{ t.label }}
            </option>
          </select>
        </label>

        <div
          v-if="draft.mode === 'multiple_choice' || draft.mode === 'select_all'"
          class="choices-block"
        >
          <div class="choices-header">
            <span>Choices</span>
            <button type="button" class="pm-btn small" @click="addChoice(draft)">
              + Choice
            </button>
          </div>
          <div v-for="(c, cIdx) in draft.choices" :key="c.id" class="choice-row">
            <label class="choice-meta">
              <input v-model="c.isCorrect" type="checkbox" />
              <span class="choice-id">{{ c.id }}</span>
            </label>
            <input v-model="c.en" class="pm-input" type="text" placeholder="EN text" />
            <input v-model="c.es" class="pm-input" type="text" placeholder="ES text" />
            <button
              v-if="draft.choices.length > 2"
              type="button"
              class="pm-btn small"
              @click="removeChoice(draft, cIdx)"
            >
              ×
            </button>
          </div>
        </div>

        <label v-else-if="draft.mode === 'numerical'" class="pm-field mode-field">
          <span>Correct Numeric Answer</span>
          <input v-model="draft.correctNumeric" type="number" step="any" />
        </label>

        <p v-if="draft.error" class="pm-msg error">{{ draft.error }}</p>
      </article>
    </section>

    <ItemPreviewModal
      :open="previewItem !== null"
      :item="previewItem"
      @close="previewItem = null"
    />
  </main>
</template>

<style scoped>
.builder-header,
.draft-head,
.choices-header {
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

.header-actions,
.draft-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.drafts-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.draft-card.saved {
  opacity: 0.75;
}

.draft-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
  gap: 0.75rem;
}

.mode-field {
  max-width: 18rem;
}

.choices-block {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.choice-row {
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
}
</style>
