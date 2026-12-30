<script setup lang="ts">
import { computed, ref } from 'vue';
import type { StandardChip } from '@/services/itemsApi';

interface Props {
  modelValue: string[];
  standards: StandardChip[];
  placeholder?: string;
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: 'Search standards (e.g. HSA.REI, linear graph)...',
});

const emit = defineEmits<{
  (e: 'update:modelValue', codes: string[]): void;
}>();

const query = ref('');

const suggestions = computed(() => {
  const tokens = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];

  return props.standards
    .filter((s) => {
      if (props.modelValue.includes(s.code)) return false;
      const haystack = `${s.code} ${s.description}`.toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    })
    .slice(0, 20);
});

function add(code: string): void {
  if (!props.modelValue.includes(code)) {
    emit('update:modelValue', [...props.modelValue, code]);
  }
  query.value = '';
}

function remove(code: string): void {
  emit(
    'update:modelValue',
    props.modelValue.filter((c) => c !== code),
  );
}
</script>

<template>
  <div class="standard-picker">
    <div v-if="modelValue.length" class="pm-chip-row">
      <button
        v-for="code in modelValue"
        :key="code"
        type="button"
        class="pm-btn small pm-chip-selected"
        @click="remove(code)"
      >
        {{ code }} ×
      </button>
    </div>

    <input
      v-model="query"
      class="pm-input"
      type="search"
      :placeholder="placeholder"
    />

    <div v-if="suggestions.length" class="pm-dropdown">
      <button
        v-for="std in suggestions"
        :key="std.code"
        type="button"
        class="pm-dropdown-option"
        @click="add(std.code)"
      >
        <strong>{{ std.code }}</strong>
        <span class="pm-muted std-desc">{{ std.description }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.standard-picker {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.std-desc {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
