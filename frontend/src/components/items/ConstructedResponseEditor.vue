<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import 'mathlive'
import type { MathfieldElement } from 'mathlive'
import type { PlayerResponsePayload } from '@/domain/items'

interface PaletteSymbol {
  label: string
  insert: string
  title?: string
}

interface PaletteGroup {
  id: string
  title: string
  symbols: PaletteSymbol[]
}

const PALETTE_GROUPS: PaletteGroup[] = [
  {
    id: 'math',
    title: 'Math symbols',
    symbols: [
      { label: '+', insert: '+' },
      { label: '−', insert: '-' },
      { label: '×', insert: '\\times' },
      { label: '÷', insert: '\\div' },
      { label: '±', insert: '\\pm' },
      { label: '·', insert: '\\cdot' },
      { label: '/', insert: '/' },
      { label: '=', insert: '=' },
      { label: '≠', insert: '\\neq' },
      { label: 'a/b', insert: '\\frac{#?}{#?}', title: 'Fraction' },
      { label: 'yˣ', insert: '^{#?}', title: 'Exponent' },
      { label: '√', insert: '\\sqrt{#?}', title: 'Square root' },
      { label: '∛', insert: '\\sqrt[3]{#?}', title: 'Cube root' },
      { label: 'ⁿ√', insert: '\\sqrt[#?]{#?}', title: 'nth root' },
      { label: 'eˣ', insert: 'e^{#?}', title: 'Exponential' },
      { label: 'ln', insert: '\\ln(#?)' },
      { label: 'log', insert: '\\log(#?)' },
      { label: 'log_b', insert: '\\log_{#?}(#?)', title: 'Logarithm with base' },
      { label: 'xᵢ', insert: 'x_{#?}', title: 'Subscript' },
      { label: 'π', insert: '\\pi' },
      { label: 'i', insert: 'i' },
      { label: 'e', insert: 'e' },
      { label: '∞', insert: '\\infty' },
      { label: '°', insert: '^{\\circ}' },
      { label: '(', insert: '(' },
      { label: ')', insert: ')' },
    ],
  },
  {
    id: 'relations',
    title: 'Relations',
    symbols: [
      { label: '=', insert: '=' },
      { label: '≠', insert: '\\neq' },
      { label: '~', insert: '\\sim' },
      { label: '≁', insert: '\\nsim' },
      { label: '<', insert: '<' },
      { label: '>', insert: '>' },
      { label: '≈', insert: '\\approx' },
      { label: '≉', insert: '\\not\\approx' },
      { label: '≤', insert: '\\leq' },
      { label: '≥', insert: '\\geq' },
      { label: '≅', insert: '\\cong' },
      { label: '≇', insert: '\\ncong' },
      { label: '∴', insert: '\\therefore', title: 'Therefore' },
    ],
  },
  {
    id: 'geometry',
    title: 'Geometry',
    symbols: [
      { label: '∠', insert: '\\angle', title: 'Angle' },
      { label: '△', insert: '\\triangle', title: 'Triangle' },
      { label: '∥', insert: '\\parallel', title: 'Parallel' },
      { label: '⊥', insert: '\\perp', title: 'Perpendicular' },
      { label: '°', insert: '^{\\circ}', title: 'Degree' },
      { label: '≅', insert: '\\cong', title: 'Congruent' },
      { label: '∼', insert: '\\sim', title: 'Similar' },
      { label: 'AB̅', insert: '\\overline{AB}', title: 'Line segment' },
      { label: 'AB⃗', insert: '\\overrightarrow{AB}', title: 'Ray' },
      { label: 'AB↔', insert: '\\overleftrightarrow{AB}', title: 'Line' },
      { label: '⊙', insert: '\\odot', title: 'Circle' },
      { label: '□', insert: '\\square', title: 'Quadrilateral / square' },
    ],
  },
  {
    id: 'groups',
    title: 'Groups',
    symbols: [
      { label: '(', insert: '(' },
      { label: ')', insert: ')' },
      { label: '[', insert: '[' },
      { label: ']', insert: ']' },
      { label: '{', insert: '\\{' },
      { label: '}', insert: '\\}' },
      { label: '|x|', insert: '|#?|' },
      { label: '(x,y)', insert: '(#?,#?)' },
      { label: '[x,y]', insert: '[#?,#?]' },
      { label: '(x,y]', insert: '(#?,#?]' },
      { label: '[x,y)', insert: '[#?,#?)' },
    ],
  },
  {
    id: 'trig',
    title: 'Trigonometry',
    symbols: [
      { label: 'sin', insert: '\\sin(#?)' },
      { label: 'sec', insert: '\\sec(#?)' },
      { label: 'sin⁻¹', insert: '\\sin^{-1}(#?)' },
      { label: 'sec⁻¹', insert: '\\sec^{-1}(#?)' },
      { label: 'cos', insert: '\\cos(#?)' },
      { label: 'csc', insert: '\\csc(#?)' },
      { label: 'cos⁻¹', insert: '\\cos^{-1}(#?)' },
      { label: 'csc⁻¹', insert: '\\csc^{-1}(#?)' },
      { label: 'tan', insert: '\\tan(#?)' },
      { label: 'cot', insert: '\\cot(#?)' },
      { label: 'tan⁻¹', insert: '\\tan^{-1}(#?)' },
      { label: 'cot⁻¹', insert: '\\cot^{-1}(#?)' },
    ],
  },
  {
    id: 'stats',
    title: 'Statistics',
    symbols: [
      { label: 'μ', insert: '\\mu', title: 'Mean (population)' },
      { label: 'σ', insert: '\\sigma', title: 'Standard deviation' },
      { label: 'x̄', insert: '\\bar{x}', title: 'Sample mean x-bar' },
      { label: 'ȳ', insert: '\\bar{y}', title: 'Sample mean y-bar' },
      { label: 'xⁱ', insert: 'x^{i}' },
      { label: 'xᵢ', insert: 'x_{i}' },
      { label: 'x!', insert: '!', title: 'Factorial' },
      { label: 'Σ', insert: '\\sum', title: 'Summation' },
    ],
  },
  {
    id: 'greek',
    title: 'Greek',
    symbols: [
      { label: 'α', insert: '\\alpha' },
      { label: 'β', insert: '\\beta' },
      { label: 'γ', insert: '\\gamma' },
      { label: 'δ', insert: '\\delta' },
      { label: 'θ', insert: '\\theta' },
      { label: 'λ', insert: '\\lambda' },
      { label: 'μ', insert: '\\mu' },
      { label: 'π', insert: '\\pi' },
      { label: 'σ', insert: '\\sigma' },
      { label: 'φ', insert: '\\phi' },
      { label: 'ω', insert: '\\omega' },
      { label: 'Δ', insert: '\\Delta' },
    ],
  },
]

const props = defineProps<{
  modelValue: PlayerResponsePayload | null
  disabled?: boolean
  placeholder?: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: PlayerResponsePayload): void
  (e: 'blur'): void
}>()

const editorRef = ref<HTMLDivElement | null>(null)
const activeMathField = ref<MathfieldElement | null>(null)
const openGroupId = ref<string | null>(null)
const groupEls = new Map<string, HTMLElement>()

const undoStack = ref<string[]>([])
const redoStack = ref<string[]>([])
let lastSerialized = ''

function extractText(payload: PlayerResponsePayload | null): string {
  if (payload && payload.type === 'constructed_response') {
    return String(payload.text ?? '')
  }
  return ''
}

function setGroupRef(id: string, el: unknown): void {
  if (el instanceof HTMLElement) {
    groupEls.set(id, el)
  } else {
    groupEls.delete(id)
  }
}

function createMathField(initialLatex = ''): MathfieldElement {
  const mf = document.createElement('math-field') as MathfieldElement
  mf.className = 'inline-mf'
  mf.setAttribute('math-virtual-keyboard-policy', 'manual')
  if (props.disabled) {
    mf.setAttribute('read-only', 'true')
  }
  mf.value = initialLatex

  mf.addEventListener('pointerdown', (e) => {
    e.stopPropagation()
    activeMathField.value = mf
  })
  mf.addEventListener('focus', () => {
    activeMathField.value = mf
  })
  mf.addEventListener('input', () => {
    commitFromDom(true)
  })
  mf.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape' || e.key === 'Enter') {
      e.preventDefault()
      moveCaretAfterNode(mf)
      return
    }
    if ((e.key === 'Backspace' || e.key === 'Delete') && mf.value.trim() === '') {
      e.preventDefault()
      removeMathField(mf)
    }
  })

  mf.addEventListener('move-out', (e: Event) => {
    const detail = (e as CustomEvent<{ direction: 'forward' | 'backward' | 'upward' | 'downward' }>).detail
    if (detail.direction === 'forward') {
      e.preventDefault()
      moveCaretOutside(mf, 'after')
    } else if (detail.direction === 'backward') {
      e.preventDefault()
      moveCaretOutside(mf, 'before')
    }
  })

  return mf
}

function moveCaretAfterNode(node: Node): void {
  const editor = editorRef.value
  if (!editor) return
  activeMathField.value = null

  let next = node.nextSibling
  if (!next || next.nodeType !== Node.TEXT_NODE) {
    const spacer = document.createTextNode(' ')
    node.parentNode?.insertBefore(spacer, node.nextSibling)
    next = spacer
  }

  editor.focus()
  const range = document.createRange()
  range.setStart(next, next.textContent?.startsWith(' ') ? 1 : 0)
  range.collapse(true)
  const sel = window.getSelection()
  sel?.removeAllRanges()
  sel?.addRange(range)
}

function moveCaretOutside(mf: MathfieldElement, side: 'after' | 'before'): void {
  const parent = mf.parentNode
  if (!parent) return

  let target = side === 'after' ? mf.nextSibling : mf.previousSibling

  // Ensure there is an actual text node to land in
  if (!target || target.nodeType !== Node.TEXT_NODE) {
    target = document.createTextNode('\u00A0') // non-breaking space or ' '
    if (side === 'after') {
      parent.insertBefore(target, mf.nextSibling)
    } else {
      parent.insertBefore(target, mf)
    }
  }

  mf.blur()
  const sel = window.getSelection()
  if (!sel) return

  const range = document.createRange()
  const offset = side === 'after' ? 0 : (target.textContent?.length ?? 0)
  range.setStart(target, offset)
  range.collapse(true)
  sel.removeAllRanges()
  sel.addRange(range)
}

function removeMathField(mf: MathfieldElement): void {
  const editor = editorRef.value
  if (!editor || !mf.parentNode) return

  activeMathField.value = null
  const parent = mf.parentNode
  const prev = mf.previousSibling
  const next = mf.nextSibling

  parent.removeChild(mf)
  editor.focus()

  const range = document.createRange()
  if (prev && prev.nodeType === Node.TEXT_NODE) {
    range.setStart(prev, prev.textContent?.length ?? 0)
  } else if (next && next.nodeType === Node.TEXT_NODE) {
    range.setStart(next, 0)
  } else {
    range.selectNodeContents(editor)
    range.collapse(false)
  }
  range.collapse(true)

  const sel = window.getSelection()
  sel?.removeAllRanges()
  sel?.addRange(range)

  commitFromDom(true)
}

function onEditorKeydown(e: KeyboardEvent): void {
  if (e.key !== 'Backspace' || props.disabled) return
  const sel = window.getSelection()
  if (!sel || !sel.isCollapsed || sel.rangeCount === 0) return

  const { startContainer, startOffset } = sel.getRangeAt(0)
  const editor = editorRef.value
  if (!editor || startContainer === activeMathField.value) return

  // Case 1: caret is in a text node at offset 0 right after a <math-field>
  if (startContainer.nodeType === Node.TEXT_NODE && startOffset === 0) {
    const prev = startContainer.previousSibling
    if (prev instanceof HTMLElement && prev.tagName.toLowerCase() === 'math-field') {
      e.preventDefault()
      removeMathField(prev as MathfieldElement)
    }
  }
}

function serializeEditor(): string {
  const editor = editorRef.value
  if (!editor) return ''
  let out = ''
  const walk = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      out += node.textContent ?? ''
      return
    }
    if (node instanceof HTMLElement) {
      if (node.tagName.toLowerCase() === 'math-field') {
        const val = (node as MathfieldElement).value.trim()
        if (val) out += `$${val}$`
        return
      }
      if (node.tagName.toLowerCase() === 'br') {
        out += '\n'
        return
      }
      node.childNodes.forEach(walk)
      if (node.tagName.toLowerCase() === 'div' && node !== editor) {
        out += '\n'
      }
    }
  }
  editor.childNodes.forEach(walk)
  return out
}

function hydrateEditor(text: string): void {
  const editor = editorRef.value
  if (!editor) return
  editor.innerHTML = ''
  activeMathField.value = null

  const parts = text.split(/(\$(?:\\\$|[^$])+\$)/g)
  for (const part of parts) {
    if (!part) continue
    if (part.startsWith('$') && part.endsWith('$') && part.length >= 2) {
      editor.appendChild(createMathField(part.slice(1, -1)))
    } else {
      editor.appendChild(document.createTextNode(part))
    }
  }
  lastSerialized = text
}

function commitFromDom(pushHistory = true): void {
  const next = serializeEditor()
  if (pushHistory && next !== lastSerialized) {
    undoStack.value.push(lastSerialized)
    if (undoStack.value.length > 50) undoStack.value.shift()
    redoStack.value = []
  }
  lastSerialized = next
  emit('update:modelValue', { type: 'constructed_response', text: next })
}

function onEditorInput(): void {
  commitFromDom(true)
}

function onEditorFocus(e: FocusEvent): void {
  if (e.target === editorRef.value) {
    activeMathField.value = null
  }
}

function onEditorBlur(e: FocusEvent): void {
  const editor = editorRef.value
  const nextTarget = e.relatedTarget as Node | null
  if (editor && nextTarget && editor.contains(nextTarget)) return
  emit('blur')
}

function insertSymbol(latex: string): void {
  if (props.disabled) return

  if (activeMathField.value && document.body.contains(activeMathField.value)) {
    activeMathField.value.insert(latex, {
      selectionMode: 'placeholder',
      focus: true,
    })
    commitFromDom(true)
    return
  }

  const editor = editorRef.value
  if (!editor) return
  const mf = createMathField('')

  const sel = window.getSelection()
  if (sel && sel.rangeCount > 0 && editor.contains(sel.anchorNode)) {
    const range = sel.getRangeAt(0)
    range.deleteContents()
    range.insertNode(mf)
  } else {
    editor.appendChild(mf)
  }

  activeMathField.value = mf
  requestAnimationFrame(() => {
    mf.insert(latex, {
      selectionMode: 'placeholder',
      focus: true,
    })
    commitFromDom(true)
  })
}

function undo(): void {
  if (props.disabled || undoStack.value.length === 0) return
  const prev = undoStack.value.pop()!
  redoStack.value.push(lastSerialized)
  hydrateEditor(prev)
  emit('update:modelValue', { type: 'constructed_response', text: prev })
}

function redo(): void {
  if (props.disabled || redoStack.value.length === 0) return
  const next = redoStack.value.pop()!
  undoStack.value.push(lastSerialized)
  hydrateEditor(next)
  emit('update:modelValue', { type: 'constructed_response', text: next })
}

function clearAll(): void {
  if (props.disabled || !lastSerialized) return
  undoStack.value.push(lastSerialized)
  redoStack.value = []
  hydrateEditor('')
  emit('update:modelValue', { type: 'constructed_response', text: '' })
}

async function toggleGroup(groupId: string): Promise<void> {
  openGroupId.value = openGroupId.value === groupId ? null : groupId
  if (openGroupId.value === groupId) {
    await nextTick()
    groupEls.get(groupId)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
}

watch(
  () => props.modelValue,
  (next) => {
    const incoming = extractText(next)
    if (incoming !== lastSerialized) {
      hydrateEditor(incoming)
    }
  },
)

onMounted(() => {
  hydrateEditor(extractText(props.modelValue))
})
</script>

<template>
  <div class="cr-editor">
    <div class="cr-toolbar" role="toolbar" aria-label="Editor actions">
      <button
        type="button"
        class="cr-tool-btn"
        :disabled="disabled || undoStack.length === 0"
        title="Undo"
        aria-label="Undo"
        @mousedown.prevent
        @click="undo"
      >
        ↶
      </button>
      <button
        type="button"
        class="cr-tool-btn"
        :disabled="disabled || redoStack.length === 0"
        title="Redo"
        aria-label="Redo"
        @mousedown.prevent
        @click="redo"
      >
        ↷
      </button>
      <button
        type="button"
        class="cr-tool-btn danger"
        :disabled="disabled || !lastSerialized"
        title="Clear response"
        aria-label="Clear response"
        @mousedown.prevent
        @click="clearAll"
      >
        🗑
      </button>
    </div>

    <div class="cr-workspace">
      <div
        ref="editorRef"
        class="cr-surface"
        :class="{ disabled }"
        :contenteditable="!disabled"
        role="textbox"
        aria-multiline="true"
        :data-placeholder="placeholder ?? 'Explain your reasoning using text and math symbols…'"
        @input="onEditorInput"
        @focus="onEditorFocus"
        @blur="onEditorBlur"
        @keydown="onEditorKeydown"
      />

      <aside class="cr-palette" aria-label="Math symbol palettes">
        <div
          v-for="group in PALETTE_GROUPS"
          :key="group.id"
          :ref="(el) => setGroupRef(group.id, el)"
          class="palette-group"
        >
          <button
            type="button"
            class="palette-header"
            :class="{ open: openGroupId === group.id }"
            :aria-expanded="openGroupId === group.id"
            @mousedown.prevent
            @click="toggleGroup(group.id)"
          >
            <span class="palette-caret">{{ openGroupId === group.id ? '▾' : '▸' }}</span>
            <span>{{ group.title }}</span>
          </button>

          <div v-if="openGroupId === group.id" class="palette-grid">
            <button
              v-for="sym in group.symbols"
              :key="sym.label + sym.insert"
              type="button"
              class="sym-btn"
              :disabled="disabled"
              :title="sym.title ?? sym.insert"
              @mousedown.prevent
              @click="insertSymbol(sym.insert)"
            >
              {{ sym.label }}
            </button>
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.cr-editor {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.cr-toolbar {
  display: flex;
  gap: 0.35rem;
}

.cr-tool-btn {
  width: 2.25rem;
  height: 2rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(0, 229, 255, 0.3);
  border-radius: 5px;
  background: rgba(0, 229, 255, 0.06);
  color: inherit;
  font-size: 1rem;
  cursor: pointer;
}

.cr-tool-btn:hover:not(:disabled) {
  border-color: var(--pm-accent);
  background: rgba(0, 229, 255, 0.14);
}

.cr-tool-btn.danger:hover:not(:disabled) {
  border-color: #ff5252;
  background: rgba(255, 82, 82, 0.14);
  color: #ff8a80;
}

.cr-tool-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.cr-workspace {
  display: grid;
  grid-template-columns: 1fr 12.5rem;
  gap: 0.6rem;
  align-items: start;
}

@media (max-width: 640px) {
  .cr-workspace {
    grid-template-columns: 1fr;
  }
}

.cr-surface {
  width: 100%;
  min-height: 15rem;
  max-height: 24rem;
  overflow-y: auto;
  box-sizing: border-box;
  padding: 0.75rem;
  font-family: inherit;
  font-size: 0.98rem;
  line-height: 1.75;
  border: 1px solid rgba(0, 229, 255, 0.35);
  border-radius: 6px;
  background: transparent;
  color: inherit;
  white-space: pre-wrap;
  word-break: break-word;
}

.cr-surface:focus {
  outline: none;
  border-color: var(--pm-accent);
  box-shadow: 0 0 0 2px rgba(0, 229, 255, 0.18);
}

.cr-surface:empty::before {
  content: attr(data-placeholder);
  opacity: 0.45;
  pointer-events: none;
}

.cr-surface.disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

:deep(.inline-mf) {
  display: inline-block;
  vertical-align: middle;
  min-width: 1.4rem;
  margin: 0 0.18rem;
  padding: 0.08rem 0.28rem;
  border: 1px solid rgba(0, 229, 255, 0.4);
  border-radius: 4px;
  background: rgba(0, 229, 255, 0.08);
  color: inherit;
  font-size: 1.05rem;
}

:deep(.inline-mf:focus-within) {
  outline: none;
  border-color: var(--pm-accent);
  background: rgba(0, 229, 255, 0.14);
}

:deep(.inline-mf::part(virtual-keyboard-toggle)),
:deep(.inline-mf::part(menu-toggle)) {
  display: none;
}

.cr-palette {
  display: block;
  max-height: 20rem;
  overflow-y: auto;
  padding-right: 0.25rem;
  overscroll-behavior: contain;
}

.palette-group {
  border: 1px solid rgba(0, 229, 255, 0.25);
  border-radius: 5px;
  overflow: hidden;
  background: rgba(0, 229, 255, 0.03);
  margin-bottom: 0.25rem;
}

.palette-group:last-child {
  margin-bottom: 1.5rem;
}

.palette-header {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.42rem 0.55rem;
  border: none;
  background: transparent;
  color: var(--pm-accent);
  font-size: 0.82rem;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}

.palette-header:hover,
.palette-header.open {
  background: rgba(0, 229, 255, 0.1);
}

.palette-caret {
  font-size: 0.7rem;
  width: 0.7rem;
  display: inline-block;
}

.palette-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.25rem;
  padding: 0.35rem;
  border-top: 1px solid rgba(0, 229, 255, 0.18);
}

.sym-btn {
  min-height: 2rem;
  padding: 0.15rem;
  border: 1px solid rgba(0, 229, 255, 0.25);
  border-radius: 4px;
  background: transparent;
  color: inherit;
  font-size: 0.88rem;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.sym-btn:hover:not(:disabled) {
  border-color: var(--pm-accent);
  background: rgba(0, 229, 255, 0.14);
}

.sym-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
</style>
