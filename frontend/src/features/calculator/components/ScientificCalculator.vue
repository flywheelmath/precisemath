<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import 'mathlive'
import type { MathfieldElement } from 'mathlive'
import { latexToExpr } from '../core/latexToExpr'
import { useFloatingWindow } from '../composables/useFloatingWindow'

interface HistoryEntry {
  expr: string
  result: string
}

type CalcTab = 'main' | 'abc' | 'func'
type AngleMode = 'RAD' | 'DEG'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const { pos, size, startDrag, startResize } = useFloatingWindow({
  x: 90,
  y: 90,
  w: 560,
  h: 460,
  minW: 480,
  minH: 400,
})

const mfRef = ref<MathfieldElement | null>(null)
const historyRef = ref<HTMLDivElement | null>(null)

const activeTab = ref<CalcTab>('main')
const angleMode = ref<AngleMode>('RAD')
const currentLatex = ref('')
const liveResult = ref('')
const history = ref<HistoryEntry[]>([])
const lastAns = ref<number | null>(null)

const undoStack = ref<string[]>([])
const redoStack = ref<string[]>([])

function factorial(n: number): number {
  if (!Number.isFinite(n) || n < 0 || Math.floor(n) !== n) return NaN
  if (n > 170) return Infinity
  let res = 1
  for (let i = 2; i <= n; i++) res *= i
  return res
}

function nPr(n: number, r: number): number {
  if (n < 0 || r < 0 || r > n || Math.floor(n) !== n || Math.floor(r) !== r) return NaN
  return factorial(n) / factorial(n - r)
}

function nCr(n: number, r: number): number {
  if (n < 0 || r < 0 || r > n || Math.floor(n) !== n || Math.floor(r) !== r) return NaN
  return factorial(n) / (factorial(r) * factorial(n - r))
}

function mean(...args: number[]): number {
  if (args.length === 0) return NaN
  return args.reduce((a, b) => a + b, 0) / args.length
}

function stdevp(...args: number[]): number {
  if (args.length === 0) return NaN
  const m = mean(...args)
  return Math.sqrt(args.reduce((sum, x) => sum + (x - m) ** 2, 0) / args.length)
}

function stdev(...args: number[]): number {
  if (args.length < 2) return NaN
  const m = mean(...args)
  return Math.sqrt(args.reduce((sum, x) => sum + (x - m) ** 2, 0) / (args.length - 1))
}

function buildScope() {
  const toRad = (x: number) => (angleMode.value === 'DEG' ? (x * Math.PI) / 180 : x)
  const fromRad = (x: number) => (angleMode.value === 'DEG' ? (x * 180) / Math.PI : x)

  return {
    pi: Math.PI,
    e: Math.E,
    ans: lastAns.value ?? 0,
    sqrt: Math.sqrt,
    nroot: (n: number, x: number) => Math.pow(x, 1 / n),
    abs: Math.abs,
    round: (x: number, d = 0) => {
      const f = 10 ** d
      return Math.round(x * f) / f
    },
    ln: Math.log,
    log: Math.log10,
    exp: Math.exp,
    sin: (x: number) => Math.sin(toRad(x)),
    cos: (x: number) => Math.cos(toRad(x)),
    tan: (x: number) => Math.tan(toRad(x)),
    asin: (x: number) => fromRad(Math.asin(x)),
    acos: (x: number) => fromRad(Math.acos(x)),
    atan: (x: number) => fromRad(Math.atan(x)),
    fact: factorial,
    nPr,
    nCr,
    mean,
    stdev,
    stdevp,
  }
}

function normalizeExpr(latex: string): string {
  // Handle nth roots \sqrt[n]{x} -> nroot(n, x) before latexToExpr strips standard \sqrt
  const withNroot = latex.replace(/\\sqrt\[([^\]]+)\]\{([^{}]+)\}/g, 'nroot($1,$2)')
  return latexToExpr(withNroot)
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi')
    .replace(/\^/g, '**')
    .replace(/(\d+(\.\d+)?)%/g, '($1/100)')
    .replace(/sin\*\*-1\(/g, 'asin(')
    .replace(/cos\*\*-1\(/g, 'acos(')
    .replace(/tan\*\*-1\(/g, 'atan(')
    .replace(/sin⁻¹\(/g, 'asin(')
    .replace(/cos⁻¹\(/g, 'acos(')
    .replace(/tan⁻¹\(/g, 'atan(')
    .replace(/(\d+(?:\.\d+)?)!/g, 'fact($1)')
}

function evaluateExpr(latex: string): number | null {
  const normalized = normalizeExpr(latex.trim())
  if (!normalized) return null
  if (/[^0-9a-zA-Z_+\-*/().,\s]/.test(normalized)) return null

  try {
    const scope = buildScope()
    const keys = Object.keys(scope)
    const values = Object.values(scope)
    const fn = new Function(...keys, `"use strict"; return (${normalized});`)
    const result = fn(...values)
    if (typeof result === 'number' && Number.isFinite(result)) {
      return Number(result.toPrecision(12))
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

function moveCursor(delta: -1 | 1): void {
  const mf = mfRef.value
  if (!mf) return
  mf.focus()
  mf.executeCommand(delta === -1 ? 'moveToPreviousChar' : 'moveToNextChar')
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

watch(angleMode, () => {
  updateLiveResult()
})

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      nextTick(() => mfRef.value?.focus())
    }
  },
)

const ABC_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', ','],
]
</script>

<template>
  <section
    v-show="open"
    class="calc-window"
    :style="{ left: `${pos.x}px`, top: `${pos.y}px`, width: `${size.w}px`, height: `${size.h}px` }"
  >
    <header class="calc-titlebar" @pointerdown="startDrag">
      <span class="calc-title">Scientific Calculator</span>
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

    <div class="calc-toolbar sci-toolbar">
      <div class="tabs">
        <button
          type="button"
          class="tab-btn"
          :class="{ active: activeTab === 'main' }"
          @mousedown.prevent
          @click="activeTab = 'main'"
        >
          main
        </button>
        <button
          type="button"
          class="tab-btn"
          :class="{ active: activeTab === 'abc' }"
          @mousedown.prevent
          @click="activeTab = 'abc'"
        >
          abc
        </button>
        <button
          type="button"
          class="tab-btn"
          :class="{ active: activeTab === 'func' }"
          @mousedown.prevent
          @click="activeTab = 'func'"
        >
          func
        </button>
      </div>

      <div class="angle-toggle" role="group" aria-label="Angle mode">
        <button
          type="button"
          class="angle-btn"
          :class="{ active: angleMode === 'RAD' }"
          @mousedown.prevent
          @click="angleMode = 'RAD'"
        >
          RAD
        </button>
        <button
          type="button"
          class="angle-btn"
          :class="{ active: angleMode === 'DEG' }"
          @mousedown.prevent
          @click="angleMode = 'DEG'"
        >
          DEG
        </button>
      </div>

      <div class="toolbar-actions">
        <button type="button" class="tool-btn" :disabled="undoStack.length === 0" title="Undo" @mousedown.prevent @click="undo">↶</button>
        <button type="button" class="tool-btn" :disabled="redoStack.length === 0" title="Redo" @mousedown.prevent @click="redo">↷</button>
        <button type="button" class="tool-btn text-btn" :disabled="!currentLatex && history.length === 0" @mousedown.prevent @click="clearAll">clear all</button>
      </div>
    </div>

    <!-- MAIN TAB -->
    <div v-if="activeTab === 'main'" class="keypad-main">
      <div class="kp-block-left">
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('^{2}')"><em>a</em><sup>2</sup></button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('^{#?}')"><em>a</em><sup><em>b</em></sup></button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('|#?|')">|<em>a</em>|</button>

        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\sqrt{#?}')">√</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\sqrt[#?]{#?}')"><sup><em>n</em></sup>√</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\pi')">π</button>

        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\sin(#?)')">sin</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\cos(#?)')">cos</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\tan(#?)')">tan</button>

        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('(')">(</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken(')')">)</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken(',')">,</button>
      </div>

      <div class="kp-block-center">
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('7')">7</button>
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('8')">8</button>
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('9')">9</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\div')">÷</button>

        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('4')">4</button>
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('5')">5</button>
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('6')">6</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\times')">×</button>

        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('1')">1</button>
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('2')">2</button>
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('3')">3</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('-')">−</button>

        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('0')">0</button>
        <button type="button" class="kp-btn num" @mousedown.prevent @click="insertToken('.')">.</button>
        <button type="button" class="kp-btn op" :disabled="lastAns === null" @mousedown.prevent @click="insertToken('ans')">ans</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('+')">+</button>
      </div>

      <div class="kp-block-right">
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('%')">%</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\frac{#?}{#?}')">a/b</button>
        <button type="button" class="kp-btn num" @mousedown.prevent @click="moveCursor(-1)">←</button>
        <button type="button" class="kp-btn num" @mousedown.prevent @click="moveCursor(1)">→</button>
        <button type="button" class="kp-btn num span-2" title="Backspace" @mousedown.prevent @click="backspace">⌫</button>
        <button type="button" class="kp-btn enter span-2" @mousedown.prevent @click="submitExpr">↵</button>
      </div>
    </div>

    <!-- FUNC TAB -->
    <div v-else-if="activeTab === 'func'" class="keypad-func">
      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\sin(#?)')">sin</button>
      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\cos(#?)')">cos</button>
      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\tan(#?)')">tan</button>
      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('^{#?}')"><em>a</em><sup><em>b</em></sup></button>
      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\sqrt{#?}')">√</button>
      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\sqrt[#?]{#?}')"><sup><em>n</em></sup>√</button>

      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\sin^{-1}(#?)')">sin<sup>−1</sup></button>
      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\cos^{-1}(#?)')">cos<sup>−1</sup></button>
      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\tan^{-1}(#?)')">tan<sup>−1</sup></button>
      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('e^{#?}')"><em>e</em><sup><em>x</em></sup></button>
      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('abs(#?)')">abs</button>
      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('round(#?)')">round</button>

      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('mean(#?)')">mean</button>
      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('stdev(#?)')">stdev</button>
      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('stdevp(#?)')">stdevp</button>
      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\ln(#?)')">ln</button>
      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\log(#?)')">log</button>
      <button type="button" class="kp-btn num" title="Backspace" @mousedown.prevent @click="backspace">⌫</button>

      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('nPr(#?,#?)')">nPr</button>
      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('nCr(#?,#?)')">nCr</button>
      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('!')">!</button>
      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('e')"><em>e</em></button>
      <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('\\pi')">π</button>
      <button type="button" class="kp-btn enter" @mousedown.prevent @click="submitExpr">↵</button>
    </div>

    <!-- ABC TAB -->
    <div v-else class="keypad-abc">
      <div v-for="(row, rIdx) in ABC_ROWS" :key="rIdx" class="abc-row">
        <button
          v-for="ch in row"
          :key="ch"
          type="button"
          class="kp-btn op"
          @mousedown.prevent
          @click="insertToken(ch)"
        >
          {{ ch }}
        </button>
      </div>
      <div class="abc-row bottom">
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken('(')">(</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken(')')">)</button>
        <button type="button" class="kp-btn op" @mousedown.prevent @click="insertToken(' ')">space</button>
        <button type="button" class="kp-btn num" title="Backspace" @mousedown.prevent @click="backspace">⌫</button>
        <button type="button" class="kp-btn enter" @mousedown.prevent @click="submitExpr">↵</button>
      </div>
    </div>

    <div class="calc-resize-handle" @pointerdown.stop="startResize" />
  </section>
</template>

<style scoped>
.sci-toolbar {
  padding: 0 0.45rem;
  height: 2.35rem;
}

.tabs {
  display: flex;
  height: 100%;
}

.tab-btn {
  border: none;
  border-bottom: 2.5px solid transparent;
  background: transparent;
  color: #4b5563;
  font-size: 0.85rem;
  padding: 0 0.7rem;
  cursor: pointer;
}

.tab-btn.active {
  border-bottom-color: #2563eb;
  color: #111827;
  font-weight: 600;
}

.angle-toggle {
  display: inline-flex;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  overflow: hidden;
  background: #ffffff;
}

.angle-btn {
  border: none;
  background: transparent;
  color: #374151;
  font-size: 0.72rem;
  font-weight: 600;
  padding: 0.22rem 0.5rem;
  cursor: pointer;
}

.angle-btn.active {
  background: #dbeafe;
  color: #1d4ed8;
}

.toolbar-actions {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.keypad-main {
  display: grid;
  grid-template-columns: 3fr 4fr 2fr;
  gap: 0.65rem;
  padding: 0.45rem;
  background: #f3f4f6;
}

.kp-block-left {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.3rem;
}

.kp-block-center {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.3rem;
}

.kp-block-right {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.3rem;
}

.keypad-func {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 0.3rem;
  padding: 0.45rem;
  background: #f3f4f6;
}

.keypad-abc {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  padding: 0.45rem;
  background: #f3f4f6;
}

.abc-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
  gap: 0.25rem;
}

.span-2 {
  grid-column: span 2;
}
</style>
