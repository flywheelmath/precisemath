<script setup lang="ts">
import { ref } from 'vue'

defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'toggle'): void
  (e: 'insert', text: string, cursorOffset?: number): void
  (e: 'backspace'): void
  (e: 'move-cursor', delta: -1 | 1): void
  (e: 'enter'): void
}>()

const mode = ref<'math' | 'abc'>('math')
const shifted = ref(false)
const showFunctions = ref(false)

const FUNCTION_ITEMS = [
  { label: 'sin', text: 'sin()', offset: -1 },
  { label: 'cos', text: 'cos()', offset: -1 },
  { label: 'tan', text: 'tan()', offset: -1 },
  { label: 'log', text: 'log()', offset: -1 },
  { label: 'ln', text: 'ln()', offset: -1 },
  { label: 'abs', text: 'abs()', offset: -1 },
  { label: 'floor', text: 'floor()', offset: -1 },
  { label: 'ceil', text: 'ceil()', offset: -1 },
]

const ROW_1 = ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p']
const ROW_2 = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l']
const ROW_3 = ['z', 'x', 'c', 'v', 'b', 'n', 'm']

function pressLetter(ch: string): void {
  emit('insert', shifted.value ? ch.toUpperCase() : ch)
  if (shifted.value) shifted.value = false
}

function insertFn(text: string, offset: number): void {
  emit('insert', text, offset)
  showFunctions.value = false
}
</script>

<template>
  <div class="kb-container">
    <!-- Top-left collapse/expand tab -->
    <button
      type="button"
      class="kb-toggle-tab"
      :title="open ? 'Hide keyboard' : 'Show keyboard'"
      @mousedown.prevent
      @click="emit('toggle')"
    >
      <svg viewBox="0 0 24 16" width="18" height="12" aria-hidden="true">
        <rect x="1" y="1" width="22" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.6" />
        <rect x="4" y="4" width="2.5" height="2" fill="currentColor" />
        <rect x="8" y="4" width="2.5" height="2" fill="currentColor" />
        <rect x="12" y="4" width="2.5" height="2" fill="currentColor" />
        <rect x="16" y="4" width="4" height="2" fill="currentColor" />
        <rect x="4" y="7.5" width="3.5" height="2" fill="currentColor" />
        <rect x="9" y="7.5" width="2.5" height="2" fill="currentColor" />
        <rect x="13" y="7.5" width="2.5" height="2" fill="currentColor" />
        <rect x="17" y="7.5" width="3" height="2" fill="currentColor" />
        <rect x="6" y="11" width="12" height="2" fill="currentColor" />
      </svg>
      <span class="kb-caret">{{ open ? '▾' : '▸' }}</span>
    </button>

    <div v-if="open" class="kb-tray" @mousedown.prevent>
      <!-- MATH PAD (1 2 3) -->
      <div v-if="mode === 'math'" class="kb-math-layout">
        <!-- Left variable/symbol block -->
        <div class="kb-grid kb-4col">
          <button type="button" class="k k-light italic" @click="emit('insert', 'x')">x</button>
          <button type="button" class="k k-light italic" @click="emit('insert', 'y')">y</button>
          <button type="button" class="k k-light italic" @click="emit('insert', '^2')">a²</button>
          <button type="button" class="k k-light italic" @click="emit('insert', '^')">aᵇ</button>

          <button type="button" class="k k-light" @click="emit('insert', '(')">(</button>
          <button type="button" class="k k-light" @click="emit('insert', ')')">)</button>
          <button type="button" class="k k-light" @click="emit('insert', '<')">&lt;</button>
          <button type="button" class="k k-light" @click="emit('insert', '>')">&gt;</button>

          <button type="button" class="k k-light" @click="emit('insert', 'abs()', -1)">|a|</button>
          <button type="button" class="k k-light" @click="emit('insert', ',')">,</button>
          <button type="button" class="k k-light" @click="emit('insert', '<=')">≤</button>
          <button type="button" class="k k-light" @click="emit('insert', '>=')">≥</button>

          <button type="button" class="k k-gray kb-mode-btn" @click="mode = 'abc'">A B C</button>
          <button type="button" class="k k-light" @click="emit('insert', 'sqrt()', -1)">√</button>
          <button type="button" class="k k-light" @click="emit('insert', 'pi')">π</button>
        </div>

        <!-- Center numpad -->
        <div class="kb-grid kb-4col">
          <button type="button" class="k k-gray" @click="emit('insert', '7')">7</button>
          <button type="button" class="k k-gray" @click="emit('insert', '8')">8</button>
          <button type="button" class="k k-gray" @click="emit('insert', '9')">9</button>
          <button type="button" class="k k-light" @click="emit('insert', '/')">÷</button>

          <button type="button" class="k k-gray" @click="emit('insert', '4')">4</button>
          <button type="button" class="k k-gray" @click="emit('insert', '5')">5</button>
          <button type="button" class="k k-gray" @click="emit('insert', '6')">6</button>
          <button type="button" class="k k-light" @click="emit('insert', '*')">×</button>

          <button type="button" class="k k-gray" @click="emit('insert', '1')">1</button>
          <button type="button" class="k k-gray" @click="emit('insert', '2')">2</button>
          <button type="button" class="k k-gray" @click="emit('insert', '3')">3</button>
          <button type="button" class="k k-light" @click="emit('insert', '-')">−</button>

          <button type="button" class="k k-gray" @click="emit('insert', '0')">0</button>
          <button type="button" class="k k-gray" @click="emit('insert', '.')">.</button>
          <button type="button" class="k k-light" @click="emit('insert', '=')">=</button>
          <button type="button" class="k k-light" @click="emit('insert', '+')">+</button>
        </div>

        <!-- Right control block -->
        <div class="kb-controls">
          <div class="fn-wrap">
            <button type="button" class="k k-gray full-w" @click="showFunctions = !showFunctions">
              functions
            </button>
            <div v-if="showFunctions" class="fn-popover">
              <button
                v-for="fn in FUNCTION_ITEMS"
                :key="fn.label"
                type="button"
                class="fn-item"
                @click="insertFn(fn.text, fn.offset)"
              >
                {{ fn.label }}
              </button>
            </div>
          </div>

          <div class="kb-arrow-row">
            <button type="button" class="k k-gray" @click="emit('move-cursor', -1)">←</button>
            <button type="button" class="k k-gray" @click="emit('move-cursor', 1)">→</button>
          </div>

          <button type="button" class="k k-gray full-w" title="Backspace" @click="emit('backspace')">
            ⌫
          </button>

          <button type="button" class="k k-blue full-w" title="Enter / New expression" @click="emit('enter')">
            ↵
          </button>
        </div>
      </div>

      <!-- ALPHA PAD (A B C) -->
      <div v-else class="kb-abc-layout">
        <div class="abc-row">
          <button
            v-for="ch in ROW_1"
            :key="ch"
            type="button"
            class="k k-light italic"
            @click="pressLetter(ch)"
          >
            {{ shifted ? ch.toUpperCase() : ch }}
          </button>
        </div>

        <div class="abc-row">
          <button
            v-for="ch in ROW_2"
            :key="ch"
            type="button"
            class="k k-light italic"
            @click="pressLetter(ch)"
          >
            {{ shifted ? ch.toUpperCase() : ch }}
          </button>
          <button type="button" class="k k-light italic" @click="emit('insert', 'theta')">θ</button>
        </div>

        <div class="abc-row">
          <button
            type="button"
            class="k k-gray wide"
            :class="{ 'shift-on': shifted }"
            @click="shifted = !shifted"
          >
            ⬆
          </button>
          <button
            v-for="ch in ROW_3"
            :key="ch"
            type="button"
            class="k k-light italic"
            @click="pressLetter(ch)"
          >
            {{ shifted ? ch.toUpperCase() : ch }}
          </button>
          <button type="button" class="k k-gray wide" @click="emit('backspace')">⌫</button>
        </div>

        <div class="abc-row">
          <button type="button" class="k k-gray wide" @click="mode = 'math'">1 2 3</button>
          <button type="button" class="k k-light" @click="emit('insert', '(')">(</button>
          <button type="button" class="k k-light" @click="emit('insert', ')')">)</button>
          <button type="button" class="k k-light" @click="emit('insert', '[')">[</button>
          <button type="button" class="k k-light" @click="emit('insert', ']')">]</button>
          <button type="button" class="k k-light" @click="emit('insert', '{')">{</button>
          <button type="button" class="k k-light" @click="emit('insert', '}')">}</button>
          <button type="button" class="k k-light" @click="emit('insert', ',')">,</button>
          <button type="button" class="k k-blue wide-enter" @click="emit('enter')">↵</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.kb-container {
  position: relative;
  width: 100%;
  box-sizing: border-box;
  flex-shrink: 0;
  border-top: 1px solid #cbd5e1;
  background: #f1f5f9;
  user-select: none;
}

.kb-toggle-tab {
  position: absolute;
  top: -26px;
  left: 8px;
  height: 26px;
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0 0.5rem;
  background: #f1f5f9;
  border: 1px solid #cbd5e1;
  border-bottom: none;
  border-radius: 6px 6px 0 0;
  color: #334155;
  cursor: pointer;
}

.kb-caret {
  font-size: 0.7rem;
}

.kb-tray {
  padding: 0.45rem 0.5rem;
}

.kb-math-layout {
  display: grid;
  grid-template-columns: 1.1fr 1.1fr 0.75fr;
  gap: 0.65rem;
  align-items: stretch;
}

.kb-grid {
  display: grid;
  gap: 0.25rem;
}

.kb-4col {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.kb-controls {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.kb-arrow-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.25rem;
}

.fn-wrap {
  position: relative;
}

.fn-popover {
  position: absolute;
  bottom: calc(100% + 4px);
  right: 0;
  z-index: 30;
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.16);
  padding: 0.3rem;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.25rem;
}

.fn-item {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  padding: 0.25rem 0.45rem;
  font-size: 0.78rem;
  color: #0f172a;
  cursor: pointer;
}

.fn-item:hover {
  background: #e2e8f0;
}

.kb-abc-layout {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.abc-row {
  display: flex;
  gap: 0.25rem;
}

.abc-row .k {
  flex: 1;
}

.abc-row .wide {
  flex: 1.5;
}

.abc-row .wide-enter {
  flex: 2;
}

.k {
  height: 2rem;
  border-radius: 4px;
  border: 1px solid #cbd5e1;
  font-size: 0.85rem;
  color: #0f172a;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 0.25rem;
}

.k-light {
  background: #ffffff;
}

.k-light:hover {
  background: #f8fafc;
}

.k-gray {
  background: #cbd5e1;
  border-color: #b6c2cf;
}

.k-gray:hover {
  background: #bcc8d6;
}

.k-blue {
  background: #2563eb;
  border-color: #1d4ed8;
  color: #ffffff;
  font-weight: 600;
}

.k-blue:hover {
  background: #1d4ed8;
}

.shift-on {
  background: #2563eb;
  color: #ffffff;
}

.italic {
  font-family: 'Times New Roman', Georgia, serif;
  font-style: italic;
}

.kb-mode-btn {
  font-size: 0.68rem;
  font-weight: 600;
}

.full-w {
  width: 100%;
}
</style>
