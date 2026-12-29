<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { parseAndCompile } from '../core/parser'
import { useFloatingWindow } from '../composables/useFloatingWindow'

interface HistoryEntry {
  expr: string
  result: string
}

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const { pos, size, startDrag, startResize } = useFloatingWindow({
  x: 100,
  y: 100,
  w: 320,
  h: 440,
  minW: 280,
  minH: 380,
})

const inputRef = ref<HTMLInputElement | null>(null)
const historyRef = ref<HTMLDivElement | null>(null)

const currentExpr = ref('')
const liveResult = ref<string>('')
const history = ref<HistoryEntry[]>([])
const lastAns = ref<number | null>(null)

const undoStack = ref<string[]>([])
const redoStack = ref<string[]>([])

function normalizeExpr(raw: string): string {
  return raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/√\(/g, 'sqrt(')
    .replace(/√(\d+(\.\d+)?)/g, 'sqrt($1)')
    .replace(/(\d+(\.\d+)?)%/g, '($1/100)')
    .replace(/\bans\b/gi, lastAns.value !== null ? String(lastAns.value) : '0')
}

function evaluateExpr(raw: string): number | null {
  const normalized = normalizeExpr(raw.trim())
  if (!normalized) return null
  try {
    const compiled = parseAndCompile(normalized, {})
    if (compiled.kind === 'numeric' && Number.isFinite(compiled.value)) {
      return Number(compiled.value.toPrecision(12))
    }
  } catch {
    return null
  }
  return null
}

function updateLiveResult(): void {
  const val = evaluateExpr(currentExpr.value)
  liveResult.value = val !== null ? String(val) : ''
}

function setExpr(next: string, pushHistory = true): void {
  if (pushHistory && next !== currentExpr.value) {
    undoStack.value.push(currentExpr.value)
    if (undoStack.value.length > 50) undoStack.value.shift()
    redoStack.value = []
  }
  currentExpr.value = next
  updateLiveResult()
}

function insertToken(token: string): void {
  const el = inputRef.value
  const val = currentExpr.value
  const start = el?.selectionStart ?? val.length
  const end = el?.selectionEnd ?? val.length
  const next = val.slice(0, start) + token + val.slice(end)
  setExpr(next, true)

  nextTick(() => {
    if (el) {
      el.focus()
      const caret = start + token.length
      el.setSelectionRange(caret, caret)
    }
  })
}

function backspace(): void {
  const el = inputRef.value
  const val = currentExpr.value
  const start = el?.selectionStart ?? val.length
  const end = el?.selectionEnd ?? val.length
  if (start === 0 && end === 0) return

  const delStart = start === end ? start - 1 : start
  const next = val.slice(0, delStart) + val.slice(end)
  setExpr(next, true)

  nextTick(() => {
    if (el) {
      el.focus()
      el.setSelectionRange(delStart, delStart)
    }
  })
}

function undo(): void {
  if (undoStack.value.length === 0) return
  const prev = undoStack.value.pop()!
  redoStack.value.push(currentExpr.value)
  setExpr(prev, false)
}

function redo(): void {
  if (redoStack.value.length === 0) return
  const next = redoStack.value.pop()!
  undoStack.value.push(currentExpr.value)
  setExpr(next, false)
}

function clearAll(): void {
  history.value = []
  setExpr('', true)
  liveResult.value = ''
  lastAns.value = null
}

function submitExpr(): void {
  const expr = currentExpr.value.trim()
  if (!expr) return
  const val = evaluateExpr(expr)
  if (val === null) {
    liveResult.value = 'Error'
    return
  }

  lastAns.value = val
  history.value.push({ expr, result: String(val) })
  setExpr('', true)
  liveResult.value = ''

  nextTick(() => {
    if (historyRef.value) {
      historyRef.value.scrollTop = historyRef.value.scrollHeight
    }
  })
}

function onInput(e: Event): void {
  setExpr((e.target as HTMLInputElement).value, true)
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      nextTick(() => inputRef.value?.focus())
    }
  },
)
</script>

<template>
  <section
    v-show="open"
    class="calc-window"
    :style="{ left: `${pos.x}px`, top: `${pos.y}px`, width: `${size.w}px`, height: `${size.h}px` }"
  >
    <header class="calc-titlebar" @pointerdown="startDrag">
      <span class="calc-title">Four-Function Calculator</span>
      <div class="calc-title-actions" @pointerdown.stop>
        <button type="button" class="tb-btn" @click="emit('close')">Hide</button>
      </div>
    </header>

    <div ref="historyRef" class="calc-history">
      <div v-for="(entry, idx) in history" :key="idx" class="history-row">
        <span class="history-expr">{{ entry.expr }}</span>
        <span class="history-res">= {{ entry.result }}</span>
      </div>
    </div>

    <div class="calc-input-bar">
      <input
        ref="inputRef"
        class="calc-input"
        type="text"
        autocomplete="off"
        :value="currentExpr"
        placeholder="0"
        @input="onInput"
        @keydown.enter.prevent="submitExpr"
      />
      <span class="calc-live-result">{{ liveResult ? `= ${liveResult}` : '' }}</span>
    </div>

    <div class="calc-toolbar">
      <button
        type="button"
        class="tool-btn"
        :disabled="undoStack.length === 0"
        title="Undo"
        @mousedown.prevent
        @click="undo"
      >
        ↶
      </button>
      <button
        type="button"
        class="tool-btn"
        :disabled="redoStack.length === 0"
        title="Redo"
        @mousedown.prevent
        @click="redo"
      >
        ↷
      </button>
      <button
        type="button"
        class="tool-btn text-btn"
        :disabled="!currentExpr && history.length === 0"
        @mousedown.prevent
        @click="clearAll"
      >
        clear all
      </button>
      <button
        type="button"
        class="tool-btn"
        title="Backspace"
        @mousedown.prevent
        @click="backspace"
      >
        ⌫
      </button>
    </div>

    <div class="keypad">
      <div class="kp-row top-row">
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('(')">(</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken(')')">)</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('√(')">√</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('%')">%</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('÷')">÷</button>
      </div>

      <div class="kp-row">
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('7')">7</button>
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('8')">8</button>
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('9')">9</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('×')">×</button>
      </div>

      <div class="kp-row">
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('4')">4</button>
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('5')">5</button>
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('6')">6</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('−')">−</button>
      </div>

      <div class="kp-row">
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('1')">1</button>
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('2')">2</button>
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('3')">3</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('+')">+</button>
      </div>

      <div class="kp-row">
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('0')">0</button>
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('.')">.</button>
        <button
          type="button"
          class="kp-btn op"
          :disabled="lastAns === null"
          @mousedown.prevent
          @click="insertToken('ans')"
        >
          ans
        </button>
        <button type="button" class="kp-btn enter" @mousedown.prevent @click="submitExpr">↵</button>
      </div>
    </div>

    <div class="calc-resize-handle" @pointerdown.stop="startResize" />
  </section>
</template>

<style scoped>
.calc-window {
  position: fixed;
  z-index: 900;
  display: flex;
  flex-direction: column;
  background: #ffffff;
  color: #111827;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.22);
  overflow: hidden;
  user-select: none;
}

.calc-titlebar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.45rem 0.7rem;
  background: #f1f5f9;
  border-bottom: 1px solid #cbd5e1;
  cursor: grab;
  flex-shrink: 0;
}

.calc-titlebar:active {
  cursor: grabbing;
}

.calc-title {
  font-size: 0.85rem;
  font-weight: 600;
  color: #0f172a;
}

.tb-btn {
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  color: #0f172a;
  font-size: 0.75rem;
  padding: 0.22rem 0.55rem;
  cursor: pointer;
}

.tb-btn:hover {
  background: #e2e8f0;
}

.calc-history {
  flex: 1;
  min-height: 70px;
  overflow-y: auto;
  padding: 0.5rem 0.7rem;
  border-bottom: 1px solid #e2e8f0;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  user-select: text;
}

.history-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 0.9rem;
  color: #334155;
  border-bottom: 1px solid #f1f5f9;
  padding-bottom: 0.2rem;
}

.history-res {
  font-weight: 600;
  color: #0f172a;
}

.calc-input-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.4rem 0.65rem;
  border-bottom: 1px solid #cbd5e1;
  background: #ffffff;
}

.calc-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  font-size: 1.15rem;
  font-family: inherit;
  color: #0f172a;
  background: transparent;
}

.calc-live-result {
  font-size: 0.95rem;
  color: #475569;
  white-space: nowrap;
}

.calc-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.3rem 0.45rem;
  background: #e5e7eb;
  border-bottom: 1px solid #cbd5e1;
}

.tool-btn {
  border: none;
  background: transparent;
  color: #374151;
  font-size: 0.95rem;
  padding: 0.2rem 0.45rem;
  border-radius: 4px;
  cursor: pointer;
}

.tool-btn:hover:not(:disabled) {
  background: #d1d5db;
}

.tool-btn:disabled {
  color: #9ca3af;
  cursor: not-allowed;
}

.tool-btn.text-btn {
  font-size: 0.8rem;
}

.keypad {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  padding: 0.4rem;
  background: #f3f4f6;
}

.kp-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.3rem;
}

.kp-row.top-row {
  grid-template-columns: 0.65fr 0.65fr 1fr 1fr 1fr;
}

.kp-btn {
  height: 2.35rem;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  font-size: 1rem;
  font-family: 'Times New Roman', Georgia, serif;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.kp-btn.num {
  background: #d1d5db;
  color: #111827;
}

.kp-btn.num:hover {
  background: #c4c9d1;
}

.kp-btn.op {
  background: #ffffff;
  color: #111827;
}

.kp-btn.op:hover:not(:disabled) {
  background: #e5e7eb;
}

.kp-btn.op:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.kp-btn.enter {
  background: #2563eb;
  border-color: #1d4ed8;
  color: #ffffff;
  font-size: 1.1rem;
}

.kp-btn.enter:hover {
  background: #1d4ed8;
}

.calc-resize-handle {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 14px;
  height: 14px;
  cursor: nwse-resize;
  background: linear-gradient(135deg, transparent 50%, #2563eb 50%);
}
</style>
