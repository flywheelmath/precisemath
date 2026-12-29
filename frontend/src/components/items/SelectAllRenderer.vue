<script setup lang="ts">
import { computed } from 'vue'
import type { ItemRendererProps, PlayerResponsePayload } from '@/domain/items'
import { localizeContent } from '@/utils/localizeContent'

const props = withDefaults(defineProps<ItemRendererProps>(), {
  disabled: false,
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: PlayerResponsePayload): void
}>()

const selectedIds = computed<string[]>(() =>
  props.modelValue?.type === 'sata' ? props.modelValue.choice_ids : [],
)

function toggleChoice(choiceId: string): void {
  if (props.disabled) return
  const next = selectedIds.value.includes(choiceId)
    ? selectedIds.value.filter((id) => id !== choiceId)
    : [...selectedIds.value, choiceId]
  emit('update:modelValue', { type: 'sata', choice_ids: next })
}
</script>

<template>
  <fieldset class="sata-fieldset" :disabled="disabled">
    <legend class="sr-only">{{ localizeContent(item.prompt, locale) }}</legend>

    <label
      v-for="choice in item.options"
      :key="choice.id"
      :for="`sata-${item.assessment_item_id}-${choice.id}`"
      class="sata-option"
      :class="{ selected: selectedIds.includes(choice.id), disabled }"
    >
      <input
        :id="`sata-${item.assessment_item_id}-${choice.id}`"
        type="checkbox"
        :value="choice.id"
        :checked="selectedIds.includes(choice.id)"
        :disabled="disabled"
        @change.stop="toggleChoice(choice.id)"
      />
      <span class="sata-label">
        {{ localizeContent(choice.label, locale) }}
      </span>
    </label>
  </fieldset>
</template>

<style scoped>
.sata-fieldset {
  border: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.sata-option {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.85rem 1rem;
  border: 1px solid rgba(0, 229, 255, 0.25);
  border-radius: 6px;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.sata-option:hover:not(.disabled) {
  border-color: rgba(0, 229, 255, 0.65);
  background: rgba(0, 229, 255, 0.06);
}

.sata-option.selected {
  border-color: #00e5ff;
  background: rgba(0, 229, 255, 0.12);
}

.sata-option.disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.sata-label {
  flex: 1;
  cursor: inherit;
  line-height: 1.4;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
</style>
