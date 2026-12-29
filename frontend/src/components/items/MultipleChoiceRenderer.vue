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
  <fieldset class="mc-fieldset" :disabled="disabled">
    <legend class="sr-only">{{ localizeContent(item.prompt, locale) }}</legend>

    <div
      v-for="choice in item.options"
      :key="choice.id"
      class="mc-option"
      :class="{ selected: selectedChoiceId === choice.id, disabled }"
      @click="selectChoice(choice.id)"
    >
      <input
        :id="`mc-${item.assessment_item_id}-${choice.id}`"
        type="radio"
        :name="`mc-${item.assessment_item_id}`"
        :value="choice.id"
        :checked="selectedChoiceId === choice.id"
        :disabled="disabled"
        @change="selectChoice(choice.id)"
      />
      <label :for="`mc-${item.assessment_item_id}-${choice.id}`" class="mc-label">
        {{ localizeContent(choice.label, locale) }}
      </label>
    </div>
  </fieldset>
</template>

<style scoped>
.mc-fieldset {
  border: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.mc-option {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.85rem 1rem;
  border: 1px solid rgba(0, 229, 255, 0.25);
  border-radius: 6px;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.mc-option:hover:not(.disabled) {
  border-color: rgba(0, 229, 255, 0.65);
  background: rgba(0, 229, 255, 0.06);
}

.mc-option.selected {
  border-color: #00e5ff;
  background: rgba(0, 229, 255, 0.12);
}

.mc-option.disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.mc-label {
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
