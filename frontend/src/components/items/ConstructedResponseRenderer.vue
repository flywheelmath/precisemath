<script setup lang="ts">
import { computed } from 'vue'
import type { ItemRendererProps, PlayerResponsePayload } from '@/domain/items'

const props = withDefaults(defineProps<ItemRendererProps>(), {
  disabled: false,
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: PlayerResponsePayload): void
}>()

const currentText = computed<string>(() =>
  props.modelValue?.type === 'constructed_response' ? props.modelValue.text : '',
)

function onInput(event: Event): void {
  if (props.disabled) return
  const target = event.target as HTMLTextAreaElement
  emit('update:modelValue', { type: 'constructed_response', text: target.value })
}
</script>

<template>
  <div class="cr-field">
    <textarea
      :id="`cr-${item.assessment_item_id}`"
      class="cr-textarea"
      rows="6"
      :value="currentText"
      :disabled="disabled"
      @input="onInput"
    />
  </div>
</template>

<style scoped>
.cr-field {
  width: 100%;
}

.cr-textarea {
  width: 100%;
  min-height: 8rem;
  padding: 0.75rem 0.9rem;
  font-size: 1rem;
  line-height: 1.5;
  color: inherit;
  background: transparent;
  border: 1px solid rgba(0, 229, 255, 0.35);
  border-radius: 6px;
  resize: vertical;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.cr-textarea:focus {
  outline: none;
  border-color: #00e5ff;
  box-shadow: 0 0 0 2px rgba(0, 229, 255, 0.18);
}

.cr-textarea:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
