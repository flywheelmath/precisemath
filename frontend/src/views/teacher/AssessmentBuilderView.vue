<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  defaultStrategyFor,
  INTERACTION_TYPE_OPTIONS,
  itemsApi,
  standardsApi,
  taxonomyApi,
  type ItemRecord,
  type StandardChip,
  type TopicTreeNode,
} from '@/services/itemsApi';
import ItemSearchPanel from '@/components/items/ItemSearchPanel.vue';
import ItemEditorPanel from '@/components/items/ItemEditorPanel.vue';
import ItemPreviewModal, { type PreviewableItem } from '@/components/items/ItemPreviewModal.vue';
import AssessmentPreviewModal from '@/components/builder/AssessmentPreviewModal.vue';
import {
  createAssessment,
  getAssessment,
  updateAssessment,
} from '@/services/engineApi';

export type CalculatorType = 'four_function' | 'scientific' | 'graphing';

const CALCULATOR_OPTIONS: { value: CalculatorType; label: string }[] = [
  { value: 'four_function', label: 'Basic (4-Function)' },
  { value: 'scientific', label: 'Scientific' },
  { value: 'graphing', label: 'Graphing' },
];

interface DraftAssessmentItem {
  item: ItemRecord;
  interaction_type: string;
  scoring_strategy: string;
  max_points: number;
  calculators: CalculatorType[];
}

const route = useRoute();
const router = useRouter();

const assessmentId = computed(() =>
  route.params.assessmentId ? String(route.params.assessmentId) : null,
);
const isEditing = computed(() => Boolean(assessmentId.value));

// --- Reference data ---
const topicTree = ref<TopicTreeNode[]>([]);
const standards = ref<StandardChip[]>([]);
const searchPanelRef = ref<InstanceType<typeof ItemSearchPanel> | null>(null);

// --- Right-pane toggle: Search <-> New / Edit / Clone ---
const rightPane = ref<'search' | 'editor'>('search');
const pickedItemIds = ref<string[]>([]);
const editorItem = ref<ItemRecord | null>(null);
const editorIsClone = ref(false);

// --- Preview modals ---
const previewItem = ref<PreviewableItem | null>(null);
const showAssessmentPreview = ref(false);

// --- Assessment draft state ---
const defaultCalculators = ref<CalculatorType[]>(['graphing']);

const assessmentForm = reactive({
  titleEn: '',
  titleEs: '',
  force_fullscreen: true,
  lock_on_exit: true,
  is_public: false,
  time_limit_minutes: '' as string | number,
});

const selectedItems = ref<DraftAssessmentItem[]>([]);
const loadingAssessment = ref(false);
const savingAssessment = ref(false);
const assessmentError = ref('');
const assessmentSuccess = ref('');

function toggleCalcInList(list: CalculatorType[], calc: CalculatorType): void {
  const idx = list.indexOf(calc);
  if (idx === -1) list.push(calc);
  else list.splice(idx, 1);
}

function applyDefaultCalculatorsToAll(): void {
  for (const entry of selectedItems.value) {
    entry.calculators = [...defaultCalculators.value];
  }
}

function previewText(prompt: { en?: string; es?: string } | string): string {
  if (typeof prompt === 'string') return prompt;
  return prompt?.en || prompt?.es || '(Untitled item)';
}

function toPreviewable(item: ItemRecord, interactionType?: string): PreviewableItem {
  return {
    id: item.id,
    interaction_type:
      interactionType ?? item.supported_interaction_types?.[0] ?? 'mc',
    stimulus: item.stimulus as Record<string, string> | undefined,
    prompt: item.prompt as Record<string, string>,
    options: (item.options ?? []).map((opt: any) => ({
      id: opt.id,
      text: opt.text,
      label: opt.label ?? opt.text,
    })),
  };
}

const previewableAssessmentItems = computed<PreviewableItem[]>(() =>
  selectedItems.value.map((entry) => toPreviewable(entry.item, entry.interaction_type))
);

async function loadTree(): Promise<void> {
  topicTree.value = await taxonomyApi.getTree();
}

async function loadReferenceData(): Promise<void> {
  const [tree, stds] = await Promise.all([
    taxonomyApi.getTree(),
    standardsApi.list(),
  ]);
  topicTree.value = tree;
  standards.value = stds;
}

async function loadExistingAssessment(id: string): Promise<void> {
  loadingAssessment.value = true;
  assessmentError.value = '';
  try {
    const existing = await getAssessment(id);
    assessmentForm.titleEn = existing.title?.en ?? '';
    assessmentForm.titleEs = existing.title?.es ?? '';
    assessmentForm.force_fullscreen = Boolean(existing.force_fullscreen);
    assessmentForm.lock_on_exit = Boolean(existing.lock_on_exit);
    assessmentForm.is_public = Boolean(existing.is_public);
    assessmentForm.time_limit_minutes =
      existing.time_limit_seconds != null && existing.time_limit_seconds > 0
        ? Math.round(existing.time_limit_seconds / 60)
        : '';

    if (Array.isArray(existing.default_calculators)) {
      defaultCalculators.value = [...existing.default_calculators];
    }

    if (Array.isArray(existing.items)) {
      const hydrated = await Promise.all(
        existing.items.map(async (row: any) => {
          const itemId = row.item_id ?? row.item?.id;
          const item = row.item ?? (await itemsApi.get(itemId));
          return {
            item,
            interaction_type: row.interaction_type,
            scoring_strategy: row.scoring_strategy ?? defaultStrategyFor(row.interaction_type),
            max_points: Number(row.max_points) || 1,
            calculators: Array.isArray(row.calculators)
              ? [...row.calculators]
              : [...defaultCalculators.value],
          };
        }),
      );
      selectedItems.value = hydrated;
    }
  } catch (err: any) {
    assessmentError.value =
      err?.response?.data?.detail ?? 'Failed to load assessment.';
  } finally {
    loadingAssessment.value = false;
  }
}

function addItemToAssessment(item: ItemRecord): void {
  const interactionType = item.supported_interaction_types?.[0] ?? 'mc';
  selectedItems.value.push({
    item,
    interaction_type: interactionType,
    scoring_strategy: defaultStrategyFor(interactionType),
    max_points: interactionType === 'constructed_response' ? 2 : 1,
    calculators: [...defaultCalculators.value],
  });
}

async function handleAddPickedItems(itemIds: string[]): Promise<void> {
  if (!itemIds.length) return;
  try {
    const fetched = await Promise.all(itemIds.map((id) => itemsApi.get(id)));
    for (const item of fetched) {
      addItemToAssessment(item);
    }
    pickedItemIds.value = [];
  } catch (err: any) {
    assessmentError.value = err?.message ?? 'Failed to add selected items.';
  }
}

function openCreateItem(): void {
  editorItem.value = null;
  editorIsClone.value = false;
  rightPane.value = 'editor';
}

function openEditItem(item: ItemRecord): void {
  editorItem.value = item;
  editorIsClone.value = false;
  rightPane.value = 'editor';
}

function openCloneItem(item: ItemRecord): void {
  editorItem.value = item;
  editorIsClone.value = true;
  rightPane.value = 'editor';
}

function handleItemSaved(saved: ItemRecord): void {
  const wasEditingExisting = Boolean(editorItem.value) && !editorIsClone.value;
  rightPane.value = 'search';
  editorItem.value = null;
  editorIsClone.value = false;

  if (wasEditingExisting) {
    for (const entry of selectedItems.value) {
      if (entry.item.id === saved.id) {
        entry.item = saved;
      }
    }
  } else {
    addItemToAssessment(saved);
  }

  void searchPanelRef.value?.reload();
}

function moveItem(index: number, delta: -1 | 1): void {
  const target = index + delta;
  if (target < 0 || target >= selectedItems.value.length) return;
  const arr = selectedItems.value;
  ;[arr[index], arr[target]] = [arr[target]!, arr[index]!];
}

function removeSelected(index: number): void {
  selectedItems.value.splice(index, 1);
}

function buildPayload() {
  const mins = Number(assessmentForm.time_limit_minutes);
  const timeLimitSeconds =
    assessmentForm.time_limit_minutes !== '' && Number.isFinite(mins) && mins > 0
      ? Math.round(mins * 60)
      : null;

  return {
    title: {
      en: assessmentForm.titleEn.trim(),
      es: assessmentForm.titleEs.trim(),
    },
    force_fullscreen: assessmentForm.force_fullscreen,
    lock_on_exit: assessmentForm.lock_on_exit,
    is_public: assessmentForm.is_public,
    time_limit_seconds: timeLimitSeconds,
    default_calculators: [...defaultCalculators.value],
    items: selectedItems.value.map((entry) => ({
      item_id: entry.item.id,
      interaction_type: entry.interaction_type,
      scoring_strategy: entry.scoring_strategy,
      max_points: Number(entry.max_points) || 1,
      calculators: [...entry.calculators],
    })),
  };
}

async function handleSaveAssessment(forceClone = false): Promise<void> {
  assessmentError.value = '';
  assessmentSuccess.value = '';

  if (!assessmentForm.titleEn.trim()) {
    assessmentError.value = 'Assessment title (EN) is required.';
    return;
  }
  if (selectedItems.value.length === 0) {
    assessmentError.value = 'Add at least one item to the assessment.';
    return;
  }

  savingAssessment.value = true;
  try {
    const payload = buildPayload();
    if (isEditing.value && assessmentId.value && !forceClone) {
      const updated = await updateAssessment(assessmentId.value, payload);
      assessmentSuccess.value = `Saved changes to "${updated.title.en}".`;
    } else {
      const created = await createAssessment(payload);
      assessmentSuccess.value = `Created "${created.title.en}" (${created.item_count} items).`;
      await router.push({
        name: 'assessment-proctor',
        params: { assessmentId: created.id },
      });
    }
  } catch (err: any) {
    assessmentError.value =
      err?.response?.data?.detail ?? 'Failed to save assessment.';
  } finally {
    savingAssessment.value = false;
  }
}

onMounted(async () => {
  await loadReferenceData();
  if (assessmentId.value) {
    await loadExistingAssessment(assessmentId.value);
  }
});
</script>

<template>
  <main class="pm-shell">
    <header class="pm-row-between">
      <h1 class="builder-title">
        {{ isEditing ? 'Edit Assessment' : 'New Assessment' }}
      </h1>
      <div class="pm-row">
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
      </div>
    </header>

    <div v-if="loadingAssessment" class="pm-banner">Loading assessment…</div>

    <div v-else class="builder-grid">
      <!-- Left: Assessment metadata & included items -->
      <section class="pm-panel">
        <h2 class="panel-heading">Assessment Settings &amp; Items</h2>

        <label class="pm-field">
          <span>Title (EN)</span>
          <input
            v-model="assessmentForm.titleEn"
            class="pm-input"
            type="text"
            placeholder="Algebra 1 — Unit 3 Quiz"
          />
        </label>

        <label class="pm-field">
          <span>Title (ES)</span>
          <input
            v-model="assessmentForm.titleEs"
            class="pm-input"
            type="text"
            placeholder="Álgebra 1 — Prueba Unidad 3"
          />
        </label>

        <div class="pm-row policy-row">
          <label class="pm-check">
            <input v-model="assessmentForm.force_fullscreen" type="checkbox" />
            <span>Force fullscreen</span>
          </label>
          <label class="pm-check">
            <input v-model="assessmentForm.lock_on_exit" type="checkbox" />
            <span>Lock on exit</span>
          </label>
          <label class="pm-check">
            <input v-model="assessmentForm.is_public" type="checkbox" />
            <span>Make public</span>
          </label>
          <label class="pm-field inline time-limit">
            <span>Time limit (min)</span>
            <input
              v-model="assessmentForm.time_limit_minutes"
              class="pm-input"
              type="number"
              min="0"
              placeholder="Optional"
            />
          </label>
        </div>

        <fieldset class="calc-fieldset">
          <legend>Default Calculators</legend>
          <div class="pm-row">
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
          Use the panel on the right to search existing items or create a new one.
        </p>

        <ul v-else class="selected-list">
          <li
            v-for="(entry, idx) in selectedItems"
            :key="`${entry.item.id}-${idx}`"
            class="selected-card"
          >
            <div class="selected-top">
              <strong>Q{{ idx + 1 }}.</strong>
              <span
                :key="`selected-prompt-${entry.item.id}-${idx}`"
                v-katex="previewText(entry.item.prompt)"
                class="selected-prompt"
              />
              <div class="pm-row">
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
                <button type="button" class="pm-btn small" @click="removeSelected(idx)">
                  ×
                </button>
              </div>
            </div>

            <div class="pm-row selected-controls">
              <label class="pm-field compact">
                <span>Interaction Type</span>
                <select
                  v-model="entry.interaction_type"
                  class="pm-input"
                  @change="entry.scoring_strategy = defaultStrategyFor(entry.interaction_type)"
                >
                  <option
                    v-for="t in INTERACTION_TYPE_OPTIONS"
                    :key="t.value"
                    :value="t.value"
                  >
                    {{ t.label }}
                  </option>
                </select>
              </label>

              <label class="pm-field compact">
                <span>Max Points</span>
                <input
                  v-model.number="entry.max_points"
                  class="pm-input"
                  type="number"
                  min="0"
                  step="0.5"
                />
              </label>
            </div>

            <div class="pm-row">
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

        <div class="pm-row">
          <button
            type="button"
            class="pm-btn primary"
            :disabled="savingAssessment"
            @click="handleSaveAssessment(false)"
          >
            <template v-if="isEditing">
              {{ savingAssessment ? 'Saving Changes…' : 'Save Changes' }}
            </template>
            <template v-else>
              {{ savingAssessment ? 'Creating…' : 'Create Assessment' }}
            </template>
          </button>

          <button
            v-if="isEditing"
            type="button"
            class="pm-btn"
            :disabled="savingAssessment"
            @click="handleSaveAssessment(true)"
          >
            Save as New Copy
          </button>
        </div>
      </section>

      <!-- Right: Fixed-window toggle between Search Items and New/Edit/Clone Item -->
      <aside class="right-pane">
        <div class="right-pane-scroll">
          <ItemSearchPanel
            v-if="rightPane === 'search'"
            ref="searchPanelRef"
            mode="picker"
            :topic-tree="topicTree"
            :standards="standards"
            :included-ids="selectedItems.map(e => e.item.id)"
            v-model:selected-ids="pickedItemIds"
            @create="openCreateItem"
            @edit="openEditItem"
            @clone="openCloneItem"
            @add-items="handleAddPickedItems"
          />

          <ItemEditorPanel
            v-else
            :item="editorItem"
            :is-clone="editorIsClone"
            :topic-tree="topicTree"
            :standards="standards"
            @tree-updated="loadTree"
            @saved="handleItemSaved"
            @cancel="rightPane = 'search'"
          />
        </div>
      </aside>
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
.builder-title {
  margin: 0;
  font-size: 1.5rem;
}

.builder-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
  gap: 1.25rem;
  align-items: start;
}

.panel-heading {
  margin: 0;
}

.time-limit input {
  width: 6.5rem;
}

.policy-row {
  gap: 1rem;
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

.selected-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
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

.selected-prompt {
  flex: 1;
  min-width: 0;
  font-size: 0.9rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.selected-controls {
  gap: 0.85rem;
  align-items: flex-end;
}

.right-pane {
  position: sticky;
  top: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  max-height: calc(100vh - 2rem);
}

.right-pane-scroll {
  overflow-y: auto;
  min-height: 0;
}
</style>
