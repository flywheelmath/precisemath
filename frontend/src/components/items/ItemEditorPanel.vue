<!-- src/components/items/ItemEditorPanel.vue -->
<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import {
  itemsApi,
  INTERACTION_TYPE_OPTIONS,
  type ItemRecord,
  type ItemWritePayload,
  type StandardChip,
  type TopicTreeNode,
} from '@/services/itemsApi';
import SkillTagPicker from '@/components/builder/SkillTagPicker.vue';
import ItemPreviewModal, { type PreviewableItem } from '@/components/items/ItemPreviewModal.vue';

interface ChoiceDraft {
  id: string;
  en: string;
  es: string;
  isCorrect: boolean;
}

interface Props {
  item: ItemRecord | null;
  isClone?: boolean;
  topicTree: TopicTreeNode[];
  standards: StandardChip[];
  presetStandards?: string[];
}

const props = withDefaults(defineProps<Props>(), {
  isClone: false,
  presetStandards: () => [],
});

const emit = defineEmits<{
  (e: 'saved', saved: ItemRecord): void;
  (e: 'cancel'): void;
  (e: 'tree-updated'): void;
}>();

const saving = ref(false);
const translating = ref(false);
const showRawJson = ref(false);
const errorMsg = ref('');
const standardQuery = ref('');
const showPreview = ref(false);

const draft = reactive({
  stimulusEn: '',
  stimulusEs: '',
  promptEn: '',
  promptEs: '',
  supportedInteractionTypes: ['mc'] as string[],
  standards: [] as string[],
  skills: [] as number[],
  choices: [
    { id: 'A', en: '', es: '', isCorrect: true },
    { id: 'B', en: '', es: '', isCorrect: false },
  ] as ChoiceDraft[],
  correctNumeric: '',
  optionsJson: '[]',
  correctResponseJson: '{}',
});

const hasChoiceType = computed(
  () =>
    draft.supportedInteractionTypes.includes('mc') ||
    draft.supportedInteractionTypes.includes('sata')
);

const hasNumericType = computed(() =>
  draft.supportedInteractionTypes.includes('numerical')
);

const previewItem = computed<PreviewableItem>(() => {
  const stimulus: Record<string, string> = {};
  if (draft.stimulusEn.trim()) stimulus.en = draft.stimulusEn.trim();
  if (draft.stimulusEs.trim()) stimulus.es = draft.stimulusEs.trim();

  let options: PreviewableItem['options'] = [];
  if (showRawJson.value) {
    try {
      const parsed = JSON.parse(draft.optionsJson || '[]');
      if (Array.isArray(parsed)) options = parsed;
    } catch {
      options = [];
    }
  } else if (hasChoiceType.value) {
    options = draft.choices
      .filter((c) => c.en.trim() || c.es.trim())
      .map((c) => ({
        id: c.id,
        text: { en: c.en.trim(), es: c.es.trim() },
      }));
  }

  return {
    id: props.item && !props.isClone ? props.item.id : 'draft-preview',
    interaction_type: draft.supportedInteractionTypes[0] || 'mc',
    stimulus: Object.keys(stimulus).length > 0 ? stimulus : undefined,
    prompt: {
      en: draft.promptEn.trim(),
      es: draft.promptEs.trim(),
    },
    options,
  };
});

function makeDefaultChoices(): ChoiceDraft[] {
  return [
    { id: 'A', en: '', es: '', isCorrect: true },
    { id: 'B', en: '', es: '', isCorrect: false },
  ];
}

function populateFromItem(source: ItemRecord | null): void {
  errorMsg.value = '';
  standardQuery.value = '';
  showRawJson.value = false;
  showPreview.value = false;

  if (!source) {
    draft.stimulusEn = '';
    draft.stimulusEs = '';
    draft.promptEn = '';
    draft.promptEs = '';
    draft.supportedInteractionTypes = ['mc'];
    draft.standards = [...props.presetStandards];
    draft.skills = [];
    draft.choices = makeDefaultChoices();
    draft.correctNumeric = '';
    draft.optionsJson = '[]';
    draft.correctResponseJson = '{}';
    return;
  }

  draft.stimulusEn = source.stimulus?.en || '';
  draft.stimulusEs = source.stimulus?.es || '';
  draft.promptEn = source.prompt?.en || '';
  draft.promptEs = source.prompt?.es || '';
  draft.supportedInteractionTypes = [...(source.supported_interaction_types || ['mc'])];
  draft.standards = [...(source.standards || [])];
  draft.skills = [...(source.skills || [])];

  const cr = (source.correct_response || {}) as Record<string, unknown>;
  const correctIds = new Set<string>(
    Array.isArray(cr.choice_ids)
      ? cr.choice_ids.map(String)
      : cr.choice_id
        ? [String(cr.choice_id)]
        : []
  );

  const rawOptions = Array.isArray(source.options) ? source.options : [];
  if (rawOptions.length > 0) {
    draft.choices = rawOptions.map((opt: any, idx: number) => {
      const id = String(opt?.id ?? String.fromCharCode(65 + idx));
      const text = opt?.text ?? opt?.label ?? {};
      return {
        id,
        en: typeof text === 'string' ? text : String(text?.en ?? ''),
        es: typeof text === 'object' ? String(text?.es ?? '') : '',
        isCorrect: correctIds.has(id),
      };
    });
  } else {
    draft.choices = makeDefaultChoices();
  }

  draft.correctNumeric = cr.value !== undefined && cr.value !== null ? String(cr.value) : '';
  draft.optionsJson = JSON.stringify(rawOptions, null, 2);
  draft.correctResponseJson = JSON.stringify(cr, null, 2);
}

watch(
  () => [props.item, props.isClone] as const,
  ([nextItem]) => populateFromItem(nextItem),
  { immediate: true }
);

const headingText = computed(() => {
  if (!props.item) return 'New Item';
  if (props.isClone) return `Clone of ${props.item.id.slice(0, 8)}`;
  return `Edit Item ${props.item.id.slice(0, 8)}`;
});

const standardSuggestions = computed(() => {
  const q = standardQuery.value.trim().toLowerCase();
  if (!q) return [];
  return props.standards
    .filter(
      (s) =>
        !draft.standards.includes(s.code) &&
        (s.code.toLowerCase().includes(q) || s.description.toLowerCase().includes(q))
    )
    .slice(0, 20);
});

function toggleInteractionType(interactionType: string): void {
  const idx = draft.supportedInteractionTypes.indexOf(interactionType);
  if (idx >= 0) {
    if (draft.supportedInteractionTypes.length > 1) {
      draft.supportedInteractionTypes.splice(idx, 1);
    }
  } else {
    draft.supportedInteractionTypes.push(interactionType);
  }
}

function addChoice(): void {
  const nextChar = String.fromCharCode(65 + draft.choices.length);
  draft.choices.push({ id: nextChar, en: '', es: '', isCorrect: false });
}

function removeChoice(idx: number): void {
  draft.choices.splice(idx, 1);
}

function addStandard(code: string): void {
  if (!draft.standards.includes(code)) draft.standards.push(code);
  standardQuery.value = '';
}

function removeStandard(code: string): void {
  draft.standards = draft.standards.filter((c) => c !== code);
}

async function autoFillSpanish(): Promise<void> {
  errorMsg.value = '';
  translating.value = true;
  try {
    if (draft.stimulusEn.trim() && !draft.stimulusEs.trim()) {
      const res = await itemsApi.translate(draft.stimulusEn, 'en', 'es');
      draft.stimulusEs = res.translated;
    }
    if (draft.promptEn.trim() && !draft.promptEs.trim()) {
      const res = await itemsApi.translate(draft.promptEn, 'en', 'es');
      draft.promptEs = res.translated;
    }
    if (hasChoiceType.value) {
      for (const c of draft.choices) {
        if (c.en.trim() && !c.es.trim()) {
          const res = await itemsApi.translate(c.en, 'en', 'es');
          c.es = res.translated;
        }
      }
    }
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Auto-translation failed.';
  } finally {
    translating.value = false;
  }
}

async function handleSave(): Promise<void> {
  errorMsg.value = '';
  if (!draft.promptEn.trim()) {
    errorMsg.value = 'English prompt is required.';
    return;
  }

  let options: unknown[] = [];
  let correct_response: Record<string, unknown> = {};

  if (showRawJson.value) {
    try {
      options = JSON.parse(draft.optionsJson || '[]');
      correct_response = JSON.parse(draft.correctResponseJson || '{}');
    } catch {
      errorMsg.value = 'Options or Correct Response contains invalid JSON.';
      return;
    }
  } else if (hasChoiceType.value) {
    options = draft.choices
      .filter((c) => c.en.trim() || c.es.trim())
      .map((c) => ({
        id: c.id,
        text: { en: c.en.trim(), es: c.es.trim() },
      }));

    const correctIds = draft.choices.filter((c) => c.isCorrect).map((c) => c.id);
    if (correctIds.length === 0) {
      errorMsg.value = 'Select at least one correct choice.';
      return;
    }

    correct_response = draft.supportedInteractionTypes.includes('sata')
      ? { choice_ids: correctIds }
      : { choice_id: correctIds[0] };
  } else if (hasNumericType.value) {
    const val = Number(draft.correctNumeric);
    if (draft.correctNumeric.trim() === '' || !Number.isFinite(val)) {
      errorMsg.value = 'Enter a valid numeric answer.';
      return;
    }
    correct_response = { value: val };
  }

  const stimulus: Record<string, string> = {};
  if (draft.stimulusEn.trim()) stimulus.en = draft.stimulusEn.trim();
  if (draft.stimulusEs.trim()) stimulus.es = draft.stimulusEs.trim();

  const payload: ItemWritePayload = {
    stimulus,
    prompt: { en: draft.promptEn.trim(), es: draft.promptEs.trim() },
    options,
    supported_interaction_types: draft.supportedInteractionTypes,
    correct_response,
    standards: draft.standards,
    skills: draft.skills,
  };

  saving.value = true;
  try {
    const shouldUpdate = Boolean(props.item) && !props.isClone;
    const saved = shouldUpdate
      ? await itemsApi.update(props.item!.id, payload)
      : await itemsApi.create(payload);
    emit('saved', saved);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Failed to save item.';
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <section class="pm-panel editor-panel">
    <div class="pm-row-between">
      <h2 class="panel-heading">{{ headingText }}</h2>
      <div class="pm-row">
        <button type="button" class="pm-btn small" @click="emit('cancel')">
          Search for Existing Items
        </button>
        <button type="button" class="pm-btn small" @click="showPreview = true">
          Preview
        </button>
        <button
          type="button"
          class="pm-btn primary small"
          :disabled="saving"
          @click="handleSave"
        >
          {{ saving ? 'Saving...' : isClone ? 'Create Clone' : 'Save Item' }}
        </button>
      </div>
    </div>

    <p v-if="errorMsg" class="pm-msg error">{{ errorMsg }}</p>

    <!-- Stacked EN / ES Stimulus & Prompt -->
    <label class="pm-field">
      <span>Stimulus (EN, optional)</span>
      <textarea
        v-model="draft.stimulusEn"
        class="pm-input"
        rows="2"
        placeholder="Shared context, table, or reading passage…"
      />
    </label>

    <label class="pm-field">
      <span>Stimulus (ES, optional)</span>
      <textarea
        v-model="draft.stimulusEs"
        class="pm-input"
        rows="2"
        placeholder="Contexto compartido, tabla o pasaje…"
      />
    </label>

    <label class="pm-field">
      <span>Prompt (EN)</span>
      <textarea
        v-model="draft.promptEn"
        class="pm-input"
        rows="3"
        placeholder="Solve for x: 2x + 3 = 11"
      />
    </label>

    <label class="pm-field">
      <span>Prompt (ES)</span>
      <textarea
        v-model="draft.promptEs"
        class="pm-input"
        rows="3"
        placeholder="Resuelve para x: 2x + 3 = 11"
      />
    </label>

    <div class="pm-row">
      <button
        type="button"
        class="pm-btn small"
        :disabled="translating || (!draft.promptEn.trim() && !draft.stimulusEn.trim())"
        @click="autoFillSpanish"
      >
        {{ translating ? 'Translating…' : 'Auto-fill ES' }}
      </button>
    </div>

    <!-- Supported Interaction Types -->
    <div class="pm-field">
      <span>Interaction Type</span>
      <div class="pm-chip-row">
        <button
          v-for="opt in INTERACTION_TYPE_OPTIONS"
          :key="opt.value"
          type="button"
          class="pm-btn small"
          :class="{ 'pm-chip-selected': draft.supportedInteractionTypes.includes(opt.value) }"
          @click="toggleInteractionType(opt.value)"
        >
          {{ opt.label }}
        </button>
      </div>
    </div>

    <!-- Adaptive Answer / Options UI -->
    <template v-if="!showRawJson">
      <div v-if="hasChoiceType" class="choices-block">
        <div class="pm-row-between">
          <span class="field-sublabel">Choices</span>
          <button type="button" class="pm-btn small" @click="addChoice">+ Choice</button>
        </div>
        <div v-for="(c, idx) in draft.choices" :key="c.id" class="choice-row">
          <label class="choice-meta">
            <input
              v-model="c.isCorrect"
              type="checkbox"
              :title="'Mark ' + c.id + ' as correct'"
            />
            <span class="choice-id">{{ c.id }}</span>
          </label>
          <input v-model="c.en" class="pm-input" type="text" placeholder="EN text" />
          <input v-model="c.es" class="pm-input" type="text" placeholder="ES text" />
          <button
            v-if="draft.choices.length > 2"
            type="button"
            class="pm-btn small"
            @click="removeChoice(idx)"
          >
            ×
          </button>
        </div>
      </div>

      <label v-if="hasNumericType" class="pm-field numeric-field">
        <span>Correct Numeric Answer</span>
        <input v-model="draft.correctNumeric" class="pm-input" type="number" step="any" />
      </label>
    </template>

    <!-- Standards -->
    <div class="pm-field">
      <span>Standards</span>
      <div v-if="draft.standards.length" class="pm-chip-row">
        <button
          v-for="code in draft.standards"
          :key="code"
          type="button"
          class="pm-btn small pm-chip-selected"
          @click="removeStandard(code)"
        >
          {{ code }} ×
        </button>
      </div>
      <input
        v-model="standardQuery"
        class="pm-input"
        type="search"
        placeholder="Search standards (e.g. HSA.REI)..."
      />
      <div v-if="standardSuggestions.length" class="pm-dropdown">
        <button
          v-for="std in standardSuggestions"
          :key="std.code"
          type="button"
          class="pm-dropdown-option"
          @click="addStandard(std.code)"
        >
          <strong>{{ std.code }}</strong>
          <span class="pm-muted std-desc">{{ std.description }}</span>
        </button>
      </div>
    </div>

    <!-- Topics & Skills -->
    <div class="pm-field">
      <span>Topics &amp; Skills</span>
      <SkillTagPicker
        v-model="draft.skills"
        :topic-tree="topicTree"
        @tree-updated="emit('tree-updated')"
      />
    </div>

    <ItemPreviewModal
      :open="showPreview"
      :item="previewItem"
      @close="showPreview = false"
    />
  </section>
</template>

<style scoped>
.editor-panel {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.panel-heading {
  margin: 0;
}

.field-sublabel {
  font-size: 0.85rem;
}

.choices-block {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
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

.numeric-field {
  max-width: 14rem;
}

.std-desc {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.82rem;
}
</style>
