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

const selectedChoiceId = computed<string | null>(() =>
  props.modelValue?.type === 'mc' ? props.modelValue.choice_id : null,
)

function selectChoice(choiceId: string): void {
  if (props.disabled) return
  emit('update:modelValue', { type: 'mc', choice_id: choiceId })
}
</script>

<template>
  <fieldset class="pm-choice-list" :disabled="disabled">
    <legend class="sr-only">{{ localizeContent(item.prompt, locale) }}</legend>

    <div
      v-for="choice in item.options"
      :key="choice.id"
      class="pm-choice-option"
      :class="{ selected: selectedChoiceId === choice.id, disabled }"
      @click="selectChoice(choice.id)"
    >
      <input
        :id="`mc-${item.assessment_item_id ?? item.id}-${choice.id}`"
        type="radio"
        :name="`mc-${item.assessment_item_id ?? item.id}`"
        :value="choice.id"
        :checked="selectedChoiceId === choice.id"
        :disabled="disabled"
        @change="selectChoice(choice.id)"
      />
      <label
        :for="`mc-${item.assessment_item_id ?? item.id}-${choice.id}`"
        :key="`mc-${item.assessment_item_id ?? item.id}-${choice.id}-${locale}`"
        v-katex="localizeContent(choice.label ?? choice.text, locale)"
        class="pm-choice-label"
      />
    </div>
  </fieldset>
</template>
