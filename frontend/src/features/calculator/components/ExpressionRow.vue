<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import 'mathlive'
import type { MathfieldElement } from 'mathlive'
import { latexToExpr } from '../core/latexToExpr'
import type { ExpressionEntry } from '../core/types'

const props = defineProps<{
  entry: ExpressionEntry
}>()

const emit = defineEmits<{
  (e: 'update:raw', value: string): void
  (e: 'focus-field', el: MathfieldElement): void
  (e: 'enter'): void
  (e: 'toggle-visible'): void
  (e: 'cycle-color'): void
  (e: 'remove'): void
}>()

const mfRef = ref<MathfieldElement | null>(null)
const isFocused = ref(false)

function onInput(): void {
  const el = mfRef.value
  if (!el) return
  emit('update:raw', latexToExpr(el.value))
}

function onFocus(): void {
  isFocused.value = true
  if (mfRef.value) emit('focus-field', mfRef.value)
}

function onBlur(): void {
  isFocused.value = false
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    emit('enter')
  }
}

defineExpose({
  focus: () => mfRef.value?.focus(),
})

// Keep MathLive in sync if raw is populated externally (e.g. "Copy to expression")
watch(
  () => props.entry.raw,
  (val) => {
    const el = mfRef.value
    if (!el) return
    if (latexToExpr(el.value) !== val) {
      el.value = val
    }
  },
)

onMounted(() => {
  if (mfRef.value && props.entry.raw) {
    mfRef.value.value = props.entry.raw
  }
})
</script>

<template>
  <div class="editor-row" :class="{ 'is-focused': isFocused, 'has-error': entry.error }">
    <div class="row-gutter" @click="emit('toggle-visible')" @contextmenu.prevent="emit('cycle-color')">
      <span
        v-if="!entry.error"
        class="gutter-dot"
        :style="{
          backgroundColor: entry.visible ? entry.color : 'transparent',
          borderColor: entry.color,
        }"
        title="Toggle visibility (right-click to cycle color)"
      />
      <span v-else class="gutter-error" title="Invalid expression">!</span>
    </div>

    <div class="row-content">
      <math-field
        ref="mfRef"
        class="desmos-mathfield"
        virtual-keyboard-mode="manual"
        smart-mode="false"
        @input="onInput"
        @focus="onFocus"
        @blur="onBlur"
        @keydown="onKeyDown"
      />
      <div v-if="entry.error" class="row-error">{{ entry.error }}</div>
      <div v-else-if="entry.numericValue !== null" class="row-numeric">
        = {{ Number(entry.numericValue.toPrecision(8)) }}
      </div>
    </div>

    <button type="button" class="row-remove" title="Remove" @click="emit('remove')">
      ×
    </button>
  </div>
</template>

<style scoped>
.editor-row {
  display: flex;
  align-items: stretch;
  min-height: 3.1rem;
  background: #ffffff;
  border-bottom: 1px solid #e5e7eb;
}

.editor-row.is-focused {
  box-shadow: inset 0 1px 0 #2563eb, inset 0 -1px 0 #2563eb;
}

.row-gutter {
  width: 34px;
  flex-shrink: 0;
  background: #f1f5f9;
  border-right: 1px solid #e5e7eb;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.editor-row.is-focused .row-gutter {
  background: #2563eb;
  border-right-color: #2563eb;
}

.gutter-dot {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2px solid;
  box-sizing: border-box;
}

.editor-row.is-focused .gutter-dot {
  border-color: #ffffff !important;
}

.gutter-error {
  font-size: 0.78rem;
  font-weight: 700;
  color: #dc2626;
}

.editor-row.is-focused .gutter-error {
  color: #ffffff;
}

.row-content {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 0.25rem 0.5rem;
}

.desmos-mathfield {
  width: 100%;
  border: none;
  background: transparent;
  font-size: 1.05rem;
  color: #111827;
  outline: none;
  --caret-color: #111827;
  --selection-background-color: rgba(37, 99, 235, 0.18);
  --contains-highlight-background-color: transparent;
}

.desmos-mathfield::part(virtual-keyboard-toggle),
.desmos-mathfield::part(menu-toggle) {
  display: none;
}

.row-numeric {
  font-size: 0.85rem;
  color: #475569;
  font-family: ui-monospace, monospace;
  align-self: flex-end;
  padding-right: 0.25rem;
}

.row-error {
  font-size: 0.72rem;
  color: #dc2626;
}

.row-remove {
  width: 26px;
  flex-shrink: 0;
  background: transparent;
  border: none;
  color: #cbd5e1;
  font-size: 1.2rem;
  line-height: 1;
  cursor: pointer;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 0.35rem;
}

.row-remove:hover {
  color: #64748b;
}
</style>
