<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import renderMathInElement from 'katex/contrib/auto-render'
import { getItemRenderer } from '@/components/items/registry'
import { localizeContent } from '@/utils/localizeContent'
import type { SupportedLocale } from '@/i18n'
import type { PlayerResponsePayload } from '@/domain/items'

export interface PreviewableItem {
  id: string
  interaction_type: string
  stimulus?: Record<string, string>
  prompt: Record<string, string>
  options?: Array<{ id: string; text?: Record<string, string>; label?: Record<string, string> }>
}

const props = defineProps<{
  open: boolean
  item: PreviewableItem | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const locale = ref<SupportedLocale>('en')
const mockResponse = ref<PlayerResponsePayload | null>(null)

const renderer = computed(() =>
  props.item ? getItemRenderer(props.item.interaction_type) : null,
)

watch(
  () => props.item?.id,
  () => {
    mockResponse.value = null
  },
)

const bodyRef = ref<HTMLElement | null>(null)

async function renderMath(): Promise<void> {
  await nextTick()
  if (!bodyRef.value) return
  renderMathInElement(bodyRef.value, {
    delimiters: [
      { left: '$$', right: '$$', display: true },
      { left: '\\[', right: '\\]', display: true },
      { left: '$', right: '$', display: false },
      { left: '\\(', right: '\\)', display: false },
    ],
    throwOnError: false,
  })
}

watch(
  () => [props.open, props.item?.id, locale.value],
  () => {
    if (props.open && props.item) {
      void renderMath()
    }
  },
  { immediate: true },
)
</script>

<template>
  <div v-if="open && item" class="preview-backdrop" @click.self="emit('close')">
    <div class="preview-modal pm-card">
      <header class="preview-header">
        <strong>Item Preview</strong>
        <div class="preview-actions">
          <button
            type="button"
            class="pm-btn small"
            :class="{ primary: locale === 'en' }"
            @click="locale = 'en'"
          >
            EN
          </button>
          <button
            type="button"
            class="pm-btn small"
            :class="{ primary: locale === 'es' }"
            @click="locale = 'es'"
          >
            ES
          </button>
          <button type="button" class="pm-btn small" @click="emit('close')">Close</button>
        </div>
      </header>

      <div ref="bodyRef" class="preview-body">
        <p v-if="item.stimulus?.[locale]" class="preview-stimulus">
          {{ localizeContent(item.stimulus, locale) }}
        </p>
        <p class="preview-prompt">
          {{ localizeContent(item.prompt, locale) }}
        </p>

        <component
          :is="renderer"
          v-if="renderer"
          :item="item"
          :model-value="mockResponse"
          :locale="locale"
          @update:model-value="mockResponse = $event"
        />
        <p v-else class="pm-muted">
          No renderer registered for "{{ item.interaction_type }}".
        </p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.preview-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(5, 10, 16, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
}

.preview-modal {
  width: min(48rem, 100%);
  max-height: 85vh;
  overflow-y: auto;
  background: var(--pm-surface, var(--color-background, #ffffff));
  color: var(--color-text, inherit);
}

.preview-modal.pm-card {
  width: min(48rem, 100%);
  max-height: 85vh;
  overflow-y: auto;
  background-color: var(--color-background, #ffffff);
  color: var(--color-text, #2c3e50);
}

.preview-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
}

.preview-actions {
  display: flex;
  gap: 0.35rem;
}

.preview-body {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.preview-stimulus {
  margin: 0;
  opacity: 0.85;
  font-size: 0.95rem;
}

.preview-prompt {
  margin: 0;
  font-size: 1.08rem;
  line-height: 1.5;
}
</style>
