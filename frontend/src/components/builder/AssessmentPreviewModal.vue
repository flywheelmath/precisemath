<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import renderMathInElement from 'katex/contrib/auto-render'
import { getItemRenderer } from '@/components/items/registry'
import { localizeContent } from '@/utils/localizeContent'
import type { SupportedLocale } from '@/i18n'
import type { PlayerResponsePayload } from '@/domain/items'
import type { PreviewableItem } from '@/components/items/ItemPreviewModal.vue'

const props = defineProps<{
  open: boolean
  title: string
  items: PreviewableItem[]
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const bodyRef = ref<HTMLElement | null>(null)

const locale = ref<SupportedLocale>('en')
const index = ref(0)
const mockResponses = ref<Record<string, PlayerResponsePayload | null>>({})

const currentItem = computed(() => props.items[index.value] ?? null)
const renderer = computed(() =>
  currentItem.value ? getItemRenderer(currentItem.value.interaction_type) : null,
)

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      index.value = 0
      mockResponses.value = {}
    }
  },
)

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
  () => [props.open, currentItem.value?.id, index.value, locale.value],
  () => {
    if (props.open && currentItem.value) {
      void renderMath()
    }
  },
  { immediate: true },
)
</script>

<template>
  <div v-if="open" class="preview-backdrop" @click.self="emit('close')">
    <div class="preview-modal pm-card">
      <header class="preview-header">
        <div>
          <strong>{{ title || 'Assessment Preview' }}</strong>
          <span v-if="items.length" class="pm-muted preview-counter">
            · Item {{ index + 1 }} of {{ items.length }}
          </span>
        </div>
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

      <div v-if="currentItem" ref="bodyRef" class="preview-body">
        <p v-if="currentItem.stimulus?.[locale]" class="preview-stimulus">
          {{ localizeContent(currentItem.stimulus, locale) }}
        </p>
        <p class="preview-prompt">
          {{ localizeContent(currentItem.prompt, locale) }}
        </p>

        <component
          :is="renderer"
          v-if="renderer"
          :item="currentItem"
          :model-value="mockResponses[currentItem.id] ?? null"
          :locale="locale"
          @update:model-value="mockResponses[currentItem.id] = $event"
        />
        <p v-else class="pm-muted">
          No renderer registered for "{{ currentItem.interaction_type }}".
        </p>
      </div>
      <p v-else class="pm-muted">No items added to this assessment yet.</p>

      <footer v-if="items.length > 1" class="preview-footer">
        <button
          type="button"
          class="pm-btn small"
          :disabled="index === 0"
          @click="index -= 1"
        >
          Back
        </button>
        <button
          type="button"
          class="pm-btn small primary"
          :disabled="index >= items.length - 1"
          @click="index += 1"
        >
          Next
        </button>
      </footer>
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

.preview-header,
.preview-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
}

.preview-counter {
  margin-left: 0.35rem;
  font-size: 0.85rem;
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
