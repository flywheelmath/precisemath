<!-- src/components/items/ItemSearchPanel.vue -->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import {
  itemsApi,
  interactionTypeLabel,
  type ItemFilterParams,
  type ItemRecord,
  type StandardChip,
  type TopicTreeNode,
} from '@/services/itemsApi';
import SkillTagPicker from '@/components/builder/SkillTagPicker.vue';
import StandardTagPicker from '@/components/builder/StandardTagPicker.vue';
import { debounce } from '@/utils/debounce';

interface Props {
  topicTree: TopicTreeNode[];
  standards: StandardChip[];
  mode?: 'crud' | 'picker';
  selectedIds?: string[];
  includedIds?: string[];
  locale?: 'en' | 'es';
}

const props = withDefaults(defineProps<Props>(), {
  mode: 'crud',
  selectedIds: () => [],
  includedIds: () => [],
  locale: 'en',
});

const emit = defineEmits<{
  (e: 'create'): void;
  (e: 'edit', item: ItemRecord): void;
  (e: 'clone', item: ItemRecord): void;
  (e: 'update:selectedIds', ids: string[]): void;
  (e: 'add-items', itemIds: string[]): void;
}>();

const loading = ref(false);
const errorMsg = ref('');
const items = ref<ItemRecord[]>([]);

const filters = reactive({
  q: '',
  skills: [] as number[],
  standards: [] as string[],
});

const selectedSet = computed(() => new Set(props.selectedIds));
const includedSet = computed(() => new Set(props.includedIds));

function onSkillsFilterChange(ids: number[]): void {
  filters.skills = ids;
  void loadItems();
}

function onStandardsFilterChange(codes: string[]): void {
  filters.standards = codes;
  void loadItems();
}

async function loadItems(): Promise<void> {
  loading.value = true;
  errorMsg.value = '';
  try {
    const params: ItemFilterParams = {};
    if (filters.q.trim()) params.q = filters.q.trim();
    if (filters.skills.length) params.skill = filters.skills;
    if (filters.standards.length) params.standard = filters.standards;
    items.value = await itemsApi.list(params);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Failed to load items.';
  } finally {
    loading.value = false;
  }
}

function resetFilters(): void {
  filters.q = '';
  filters.skills = [];
  filters.standards = [];
  void loadItems();
}

function togglePick(id: string): void {
  const next = new Set(props.selectedIds);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  emit('update:selectedIds', Array.from(next));
}

let qTimer: ReturnType<typeof setTimeout> | null = null;

watch(
  () => filters.q,
  () => {
    if (qTimer) clearTimeout(qTimer);
    qTimer = setTimeout(() => {
      void loadItems();
    }, 250);
  },
);

onBeforeUnmount(() => {
  if (qTimer) clearTimeout(qTimer);
});

defineExpose({ reload: loadItems });

onMounted(() => {
  void loadItems();
});
</script>

<template>
  <section class="pm-panel search-panel">
    <div class="pm-row-between">
      <h2 class="panel-heading">Item Bank ({{ items.length }})</h2>
      <div class="pm-row">
        <button
          v-if="mode === 'picker'"
          type="button"
          class="pm-btn primary small"
          :disabled="selectedIds.length === 0"
          @click="emit('add-items', [...selectedIds])"
        >
          Add Selected ({{ selectedIds.length }})
        </button>
        <button type="button" class="pm-btn primary small" @click="emit('create')">
          Create New Item
        </button>
      </div>
    </div>

    <div class="filters-stack">
      <div class="pm-row">
        <input
          v-model="filters.q"
          class="pm-input q-input"
          type="search"
          placeholder="Search UUID, prompt, stimulus..."
          @keyup.enter="loadItems"
        />
        <button type="button" class="pm-btn small" @click="resetFilters">Reset</button>
      </div>

      <div class="pm-field">
        <span class="filter-label">Topics &amp; Skills</span>
        <SkillTagPicker
          :model-value="filters.skills"
          :topic-tree="topicTree"
          :allow-create="false"
          @update:model-value="onSkillsFilterChange"
        />
      </div>

      <div class="pm-field">
        <span class="filter-label">Standards</span>
        <StandardTagPicker
          :model-value="filters.standards"
          :standards="standards"
          placeholder="Filter by standard (e.g. HSA.REI)..."
          @update:model-value="onStandardsFilterChange"
        />
      </div>
    </div>

    <p v-if="errorMsg" class="pm-msg error">{{ errorMsg }}</p>
    <p v-if="loading" class="pm-muted">Loading items...</p>
    <p v-else-if="items.length === 0" class="pm-muted">No matching items.</p>

    <ul v-else class="item-list">
      <li
        v-for="item in items"
        :key="item.id"
        class="item-row"
        :class="{ 'is-included': includedSet.has(item.id) }"
      >
        <div class="row-main">
          <div class="pm-row">
            <input
              v-if="mode === 'picker'"
              type="checkbox"
              :checked="selectedSet.has(item.id)"
              @change="togglePick(item.id)"
            />
            <code class="uuid">{{ item.id.slice(0, 8) }}</code>
            <span v-if="includedSet.has(item.id)" class="pm-badge high">
              In Assessment
            </span>
            <span
              v-for="t in item.supported_interaction_types"
              :key="t"
              class="pm-badge"
            >
              {{ interactionTypeLabel(t) }}
            </span>
          </div>

          <p
            :key="`search-prompt-${item.id}-${props.locale}`"
            v-katex="item.prompt?.[props.locale] || item.prompt?.en || '(empty prompt)'"
            class="prompt-preview"
          />

          <div class="pm-chip-row">
            <span v-for="code in item.standards" :key="code" class="pm-badge std">
              {{ code }}
            </span>
            <span v-for="sk in item.skill_details" :key="sk.id" class="pm-badge">
              {{ sk.name }}
            </span>
          </div>
        </div>

        <div class="pm-row">
          <button
            v-if="mode === 'picker'"
            type="button"
            class="pm-btn small"
            :class="{ primary: !includedSet.has(item.id) }"
            @click="emit('add-items', [item.id])"
          >
            {{ includedSet.has(item.id) ? 'Add Again' : 'Add to Assessment' }}
          </button>
          <button type="button" class="pm-btn small" @click="emit('edit', item)">
            Edit
          </button>
          <button type="button" class="pm-btn small" @click="emit('clone', item)">
            Clone
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.search-panel,
.filters-stack {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.panel-heading {
  margin: 0;
}

.q-input {
  flex: 1 1 12rem;
  min-width: 0;
}

.filter-label {
  font-size: 0.8rem;
  opacity: 0.85;
}

.item-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.item-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 0.65rem 0.75rem;
  border: 1px solid var(--pm-border-subtle);
  border-radius: var(--pm-radius);
}

.item-row.is-included {
  border-color: var(--pm-accent);
  background: var(--pm-accent-soft);
}

.row-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.uuid {
  color: var(--pm-accent);
  font-size: 0.82rem;
}

.prompt-preview {
  margin: 0;
  font-size: 0.9rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
