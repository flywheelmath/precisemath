<script setup lang="ts">
import { computed } from 'vue'
import type { ItemRendererProps, PlayerResponsePayload } from '@/domain/items'

const props = withDefaults(defineProps<ItemRendererProps>(), {
  disabled: false,
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: PlayerResponsePayload): void
}>()

const currentValue = computed<string>(() =>
  props.modelValue?.type === 'numerical' ? props.modelValue.value : '',
)

function onInput(event: Event): void {
  if (props.disabled) return
  const target = event.target as HTMLInputElement
  emit('update:modelValue', { type: 'numerical', value: target.value })
}
</script>

<template>
  <div class="numerical-field">
    <input
      :id="`num-${item.assessment_item_id}`"
      type="text"
      inputmode="decimal"
      autocomplete="off"
      class="numerical-input"
      :value="currentValue"
      :disabled="disabled"
      placeholder="0"
      @input="onInput"
    />
  </div>
</template>

<style scoped>
.numerical-field {
  display: flex;
  align-items: center;
}

.numerical-input {
  width: 100%;
  max-width: 14rem;
  padding: 0.65rem 0.85rem;
  font-size: 1.05rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  color: inherit;
  background: transparent;
  border: 1px solid rgba(0, 229, 255, 0.35);
  border-radius: 6px;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.numerical-input:focus {
  outline: none;
  border-color: #00e5ff;
  box-shadow: 0 0 0 2px rgba(0, 229, 255, 0.18);
}

.numerical-input:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
