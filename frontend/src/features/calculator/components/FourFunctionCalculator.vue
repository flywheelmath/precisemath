<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import 'mathlive'
import type { MathfieldElement } from 'mathlive'
import { latexToExpr } from '../core/latexToExpr'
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

const mfRef = ref<MathfieldElement | null>(null)
const historyRef = ref<HTMLDivElement | null>(null)

const currentLatex = ref('')
const liveResult = ref('')
const history = ref<HistoryEntry[]>([])
const lastAns = ref<number | null>(null)

const undoStack = ref<string[]>([])
const redoStack = ref<string[]>([])

function normalizeExpr(latex: string): string {
  return latexToExpr(latex)
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/(\d+(\.\d+)?)%/g, '($1/100)')
    .replace(/\bans\b/gi, lastAns.value !== null ? String(lastAns.value) : '0')
}

function evaluateExpr(latex: string): number | null {
  const normalized = normalizeExpr(latex.trim())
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
  const val = evaluateExpr(currentLatex.value)
  liveResult.value = val !== null ? String(val) : ''
}

function setLatex(next: string, pushHistory = true): void {
  if (pushHistory && next !== currentLatex.value) {
    undoStack.value.push(currentLatex.value)
    if (undoStack.value.length > 50) undoStack.value.shift()
    redoStack.value = []
  }
  currentLatex.value = next
  if (mfRef.value && mfRef.value.value !== next) {
    mfRef.value.value = next
  }
  updateLiveResult()
}

function insertToken(latex: string): void {
  const mf = mfRef.value
  if (!mf) return
  undoStack.value.push(currentLatex.value)
  if (undoStack.value.length > 50) undoStack.value.shift()
  redoStack.value = []

  mf.insert(latex, {
    selectionMode: 'placeholder',
    focus: true,
  })
  currentLatex.value = mf.value
  updateLiveResult()
}

function backspace(): void {
  const mf = mfRef.value
  if (!mf) return
  undoStack.value.push(currentLatex.value)
  if (undoStack.value.length > 50) undoStack.value.shift()
  redoStack.value = []

  mf.focus()
  mf.executeCommand('deleteBackward')
  currentLatex.value = mf.value
  updateLiveResult()
}

function undo(): void {
  if (undoStack.value.length === 0) return
  const prev = undoStack.value.pop()!
  redoStack.value.push(currentLatex.value)
  setLatex(prev, false)
}

function redo(): void {
  if (redoStack.value.length === 0) return
  const next = redoStack.value.pop()!
  undoStack.value.push(currentLatex.value)
  setLatex(next, false)
}

function clearAll(): void {
  history.value = []
  setLatex('', true)
  liveResult.value = ''
  lastAns.value = null
}

function submitExpr(): void {
  const expr = currentLatex.value.trim()
  if (!expr) return
  const val = evaluateExpr(expr)
  if (val === null) {
    liveResult.value = 'Error'
    return
  }

  lastAns.value = val
  history.value.push({ expr: normalizeExpr(expr), result: String(val) })
  setLatex('', true)
  liveResult.value = ''

  nextTick(() => {
    if (historyRef.value) {
      historyRef.value.scrollTop = historyRef.value.scrollHeight
    }
  })
}

function onMathInput(e: Event): void {
  const mf = e.target as MathfieldElement
  setLatex(mf.value, true)
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      nextTick(() => mfRef.value?.focus())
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
      <math-field
        ref="mfRef"
        class="calc-math-field"
        math-virtual-keyboard-policy="manual"
        :value="currentLatex"
        @input="onMathInput"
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
        :disabled="!currentLatex && history.length === 0"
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
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\sqrt{#?}')">√</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('%')">%</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\div')">÷</button>
      </div>

      <div class="kp-row">
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('7')">7</button>
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('8')">8</button>
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('9')">9</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\times')">×</button>
      </div>

      <div class="kp-row">
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('4')">4</button>
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('5')">5</button>
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('6')">6</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('-')">−</button>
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
</style>
