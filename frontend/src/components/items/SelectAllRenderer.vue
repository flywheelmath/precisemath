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
  <fieldset class="pm-choice-list" :disabled="disabled">
    <legend class="sr-only">{{ localizeContent(item.prompt, locale) }}</legend>

    <label
      v-for="choice in item.options"
      :key="choice.id"
      :for="`sata-${item.assessment_item_id ?? item.id}-${choice.id}`"
      class="pm-choice-option"
      :class="{ selected: selectedIds.includes(choice.id), disabled }"
    >
      <input
        :id="`sata-${item.assessment_item_id ?? item.id}-${choice.id}`"
        type="checkbox"
        :value="choice.id"
        :checked="selectedIds.includes(choice.id)"
        :disabled="disabled"
        @change.stop="toggleChoice(choice.id)"
      />
      <span
        :key="`sata-${item.assessment_item_id ?? item.id}-${choice.id}-${locale}`"
        v-katex="localizeContent(choice.label ?? choice.text, locale)"
        class="pm-choice-label"
      />
    </label>
  </fieldset>
</template>
