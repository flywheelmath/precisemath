<script setup lang="ts">
import { ref, watch } from 'vue'
import type { PlayerResponsePayload } from '@/domain/items'

const props = defineProps<{
  modelValue: PlayerResponsePayload | null
  disabled?: boolean
  placeholder?: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: PlayerResponsePayload): void
  (e: 'blur'): void
}>()

const inputRef = ref<HTMLInputElement | null>(null)

function extractValue(payload: PlayerResponsePayload | null): string {
  if (payload && payload.type === 'numerical') {
    return String(payload.value ?? '')
  }
  return ''
}

const localValue = ref(extractValue(props.modelValue))

watch(
  () => props.modelValue,
  (next) => {
    const str = extractValue(next)
    if (str !== localValue.value) {
      localValue.value = str
    }
  },
)

function updateAndEmit(next: string, caretPos?: number): void {
  localValue.value = next
  emit('update:modelValue', { type: 'numerical', value: next })

  const el = inputRef.value
  if (el && caretPos !== undefined) {
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(caretPos, caretPos)
    })
  }
}

function onInput(e: Event): void {
  const target = e.target as HTMLInputElement
  localValue.value = target.value
  emit('update:modelValue', { type: 'numerical', value: target.value })
}

function insertAtCursor(text: string): void {
  if (props.disabled) return
  const el = inputRef.value
  const val = localValue.value
  const start = el?.selectionStart ?? val.length
  const end = el?.selectionEnd ?? val.length
  const next = val.slice(0, start) + text + val.slice(end)
  updateAndEmit(next, start + text.length)
}

function toggleNegative(): void {
  if (props.disabled) return
  const val = localValue.value
  const el = inputRef.value
  const start = el?.selectionStart ?? val.length

  if (val.startsWith('-')) {
    updateAndEmit(val.slice(1), Math.max(0, start - 1))
  } else {
    updateAndEmit('-' + val, start + 1)
  }
}

function backspace(): void {
  if (props.disabled) return
  const el = inputRef.value
  const val = localValue.value
  const start = el?.selectionStart ?? val.length
  const end = el?.selectionEnd ?? val.length

  if (start === 0 && end === 0) return
  const delStart = start === end ? start - 1 : start
  const next = val.slice(0, delStart) + val.slice(end)
  updateAndEmit(next, delStart)
}

function moveCursor(delta: -1 | 1): void {
  if (props.disabled) return
  const el = inputRef.value
  if (!el) return
  const pos = el.selectionStart ?? localValue.value.length
  const nextPos = Math.max(0, Math.min(localValue.value.length, pos + delta))
  el.focus()
  el.setSelectionRange(nextPos, nextPos)
}

function clearAll(): void {
  if (props.disabled) return
  updateAndEmit('', 0)
}
</script>

<template>
  <div class="numeric-interaction">
    <input
      ref="inputRef"
      class="numeric-input"
      type="text"
      inputmode="decimal"
      autocomplete="off"
      :value="localValue"
      :disabled="disabled"
      :placeholder="placeholder ?? 'Enter your answer'"
      @input="onInput"
      @blur="emit('blur')"
    />

    <div class="numeric-keypad" role="group" aria-label="Numeric keypad">
      <div class="keypad-row">
        <button type="button" class="kp-btn" :disabled="disabled" @mousedown.prevent @click="insertAtCursor('7')">7</button>
        <button type="button" class="kp-btn" :disabled="disabled" @mousedown.prevent @click="insertAtCursor('8')">8</button>
        <button type="button" class="kp-btn" :disabled="disabled" @mousedown.prevent @click="insertAtCursor('9')">9</button>
      </div>

      <div class="keypad-row">
        <button type="button" class="kp-btn" :disabled="disabled" @mousedown.prevent @click="insertAtCursor('4')">4</button>
        <button type="button" class="kp-btn" :disabled="disabled" @mousedown.prevent @click="insertAtCursor('5')">5</button>
        <button type="button" class="kp-btn" :disabled="disabled" @mousedown.prevent @click="insertAtCursor('6')">6</button>
      </div>

      <div class="keypad-row">
        <button type="button" class="kp-btn" :disabled="disabled" @mousedown.prevent @click="insertAtCursor('1')">1</button>
        <button type="button" class="kp-btn" :disabled="disabled" @mousedown.prevent @click="insertAtCursor('2')">2</button>
        <button type="button" class="kp-btn" :disabled="disabled" @mousedown.prevent @click="insertAtCursor('3')">3</button>
      </div>

      <div class="keypad-row">
        <button type="button" class="kp-btn" :disabled="disabled" @mousedown.prevent @click="insertAtCursor('0')">0</button>
        <button type="button" class="kp-btn" :disabled="disabled" @mousedown.prevent @click="insertAtCursor('.')">.</button>
        <button type="button" class="kp-btn" :disabled="disabled" title="Toggle negative" @mousedown.prevent @click="toggleNegative">
          −
        </button>
      </div>

      <div class="keypad-row actions">
        <button type="button" class="kp-btn fn" :disabled="disabled" title="Fraction bar" @mousedown.prevent @click="insertAtCursor('/')">
          a/b
        </button>
        <button type="button" class="kp-btn fn" :disabled="disabled" title="Move left" aria-label="Move cursor left" @mousedown.prevent @click="moveCursor(-1)">
          ←
        </button>
        <button type="button" class="kp-btn fn" :disabled="disabled" title="Move right" aria-label="Move cursor right" @mousedown.prevent @click="moveCursor(1)">
          →
        </button>
        <button type="button" class="kp-btn fn" :disabled="disabled" title="Backspace" aria-label="Backspace" @mousedown.prevent @click="backspace">
          ⌫
        </button>
        <button type="button" class="kp-btn fn clear" :disabled="disabled" @mousedown.prevent @click="clearAll">
          Clear
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.numeric-interaction {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  max-width: 19rem;
}

.numeric-input {
  width: 100%;
  box-sizing: border-box;
  padding: 0.65rem 0.85rem;
  font-size: 1.15rem;
  font-family: inherit;
  border: 1px solid rgba(0, 229, 255, 0.35);
  border-radius: 6px;
  background: transparent;
  color: inherit;
}

.numeric-input:focus {
  outline: none;
  border-color: var(--pm-accent);
  box-shadow: 0 0 0 2px rgba(0, 229, 255, 0.18);
}

.numeric-input:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.numeric-keypad {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  padding: 0.55rem;
  border: 1px solid rgba(0, 229, 255, 0.25);
  border-radius: 8px;
  background: rgba(0, 229, 255, 0.04);
  user-select: none;
}

.keypad-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.35rem;
}

.keypad-row.actions {
  grid-template-columns: 1.1fr 0.8fr 0.8fr 0.9fr 1.2fr;
}

.kp-btn {
  height: 2.45rem;
  border: 1px solid rgba(0, 229, 255, 0.3);
  border-radius: 5px;
  background: transparent;
  color: inherit;
  font-size: 1.05rem;
  font-weight: 500;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.12s ease, border-color 0.12s ease;
}

.kp-btn:hover:not(:disabled) {
  border-color: var(--pm-accent);
  background: rgba(0, 229, 255, 0.12);
}

.kp-btn:active:not(:disabled) {
  background: rgba(0, 229, 255, 0.22);
}

.kp-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.kp-btn.fn {
  font-size: 0.85rem;
  font-weight: 600;
  background: rgba(0, 229, 255, 0.08);
}

.kp-btn.clear {
  color: #ff8a80;
  border-color: rgba(255, 82, 82, 0.4);
}

.kp-btn.clear:hover:not(:disabled) {
  border-color: #ff5252;
  background: rgba(255, 82, 82, 0.15);
}
</style>
