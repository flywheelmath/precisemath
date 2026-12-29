<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import type { MathfieldElement } from 'mathlive'
import { parseAndCompile } from '../core/parser'
import { fitRegression } from '../core/regression'
import {
  DEFAULT_VIEWPORT,
  EXPR_PALETTE,
  type CalcItem,
  type DataPoint,
  type ExpressionEntry,
  type RegressionModel,
  type TableEntry,
  type TracePoint,
  type Viewport,
} from '../core/types'
import type { UserFunctionMap } from '../core/evaluator'
import {
  computeKeyPoints,
  renderGraph,
  type KeyPoint,
  type RenderableItem,
} from '../renderer/canvasRenderer'
import ExpressionRow from './ExpressionRow.vue'
import DataTablePanel from './DataTablePanel.vue'
import CalculatorKeyboard from './CalculatorKeyboard.vue'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

let nextId = 1
const genId = () => `calc_${nextId++}`

const items = ref<CalcItem[]>([
  {
    kind: 'expression',
    data: {
      id: genId(),
      raw: '',
      color: EXPR_PALETTE[0],
      visible: true,
      error: null,
      numericValue: null,
      compiled: null,
    },
  },
])

const viewport = reactive<Viewport>({ ...DEFAULT_VIEWPORT })

// Floating panel geometry
const pos = reactive({ x: 80, y: 80 })
const size = reactive({ w: 760, h: 480 })
const dragState = ref<{ startX: number; startY: number; origX: number; origY: number } | null>(null)
const resizeState = ref<{ startX: number; startY: number; origW: number; origH: number } | null>(null)

// Canvas state
const canvasRef = ref<HTMLCanvasElement | null>(null)
const panState = ref<{ startX: number; startY: number; origVp: Viewport } | null>(null)
const trace = ref<TracePoint | null>(null)
const keyPoints = ref<KeyPoint[]>([])

// Keyboard & focus state
const showKeyboard = ref(false)
const activeMathField = ref<MathfieldElement | null>(null)
const exprRowRefs = new Map<string, { focus: () => void }>()

const addMenuOpen = ref(false)
const addMenuRef = ref<HTMLElement | null>(null)

function onClickOutsideAddMenu(e: MouseEvent): void {
  if (addMenuRef.value && !addMenuRef.value.contains(e.target as Node)) {
    addMenuOpen.value = false
  }
}

function handleAddExpression(): void {
  addMenuOpen.value = false
  addExpression()
}

function handleAddTable(): void {
  addMenuOpen.value = false
  addTable()
}

function setExprRowRef(id: string, el: unknown): void {
  if (el && typeof el === 'object' && 'focus' in el) {
    exprRowRefs.set(id, el as { focus: () => void })
  } else {
    exprRowRefs.delete(id)
  }
}

function onFocusMathField(el: MathfieldElement): void {
  activeMathField.value = el
}

function toggleKeyboard(): void {
  showKeyboard.value = !showKeyboard.value
  requestAnimationFrame(draw)
}

function getActiveInput(): HTMLInputElement | null {
  const el = document.activeElement
  return el instanceof HTMLInputElement ? el : null
}

function kbInsert(text: string, cursorOffset = 0): void {
  const mf = activeMathField.value
  if (mf && document.activeElement === mf) {
    mf.executeCommand(['insert', text])
    return
  }
  const input = getActiveInput()
  if (!input) return
  const start = input.selectionStart ?? input.value.length
  const end = input.selectionEnd ?? input.value.length
  const next = input.value.slice(0, start) + text + input.value.slice(end)
  input.value = next
  const caret = start + text.length + cursorOffset
  input.setSelectionRange(caret, caret)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

function kbBackspace(): void {
  const mf = activeMathField.value
  if (mf && document.activeElement === mf) {
    mf.executeCommand('deleteBackward')
    return
  }
  const input = getActiveInput()
  if (!input) return
  const start = input.selectionStart ?? input.value.length
  const end = input.selectionEnd ?? input.value.length
  if (start === 0 && end === 0) return
  const delStart = start === end ? start - 1 : start
  input.value = input.value.slice(0, delStart) + input.value.slice(end)
  input.setSelectionRange(delStart, delStart)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

function kbMoveCursor(delta: -1 | 1): void {
  const mf = activeMathField.value
  if (mf && document.activeElement === mf) {
    mf.executeCommand(delta < 0 ? 'moveToPreviousChar' : 'moveToNextChar')
    return
  }
  const input = getActiveInput()
  if (!input) return
  const posIdx = input.selectionStart ?? 0
  const next = Math.max(0, Math.min(input.value.length, posIdx + delta))
  input.setSelectionRange(next, next)
}

function kbEnter(): void {
  const mf = activeMathField.value
  if (mf && document.activeElement === mf) {
    mf.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    return
  }
  const input = getActiveInput()
  if (input) {
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    return
  }
  addExpression()
}

// Drag & Resize
function clampPosition(): void {
  pos.x = Math.max(8, Math.min(pos.x, window.innerWidth - 180))
  pos.y = Math.max(8, Math.min(pos.y, window.innerHeight - 60))
}

function startDrag(e: PointerEvent): void {
  dragState.value = { startX: e.clientX, startY: e.clientY, origX: pos.x, origY: pos.y }
  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', stopDrag)
}

function onDragMove(e: PointerEvent): void {
  if (!dragState.value) return
  pos.x = dragState.value.origX + (e.clientX - dragState.value.startX)
  pos.y = dragState.value.origY + (e.clientY - dragState.value.startY)
  clampPosition()
}

function stopDrag(): void {
  dragState.value = null
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', stopDrag)
}

function startResize(e: PointerEvent): void {
  resizeState.value = { startX: e.clientX, startY: e.clientY, origW: size.w, origH: size.h }
  window.addEventListener('pointermove', onResizeMove)
  window.addEventListener('pointerup', stopResize)
}

function onResizeMove(e: PointerEvent): void {
  if (!resizeState.value) return
  size.w = Math.max(
    460,
    Math.min(window.innerWidth - pos.x - 8, resizeState.value.origW + (e.clientX - resizeState.value.startX)),
  )
  size.h = Math.max(
    320,
    Math.min(window.innerHeight - pos.y - 8, resizeState.value.origH + (e.clientY - resizeState.value.startY)),
  )
  draw()
}

function stopResize(): void {
  resizeState.value = null
  window.removeEventListener('pointermove', onResizeMove)
  window.removeEventListener('pointerup', stopResize)
}

// Computation & Rendering
function validPoints(table: TableEntry): DataPoint[] {
  const out: DataPoint[] = []
  for (const r of table.rows) {
    if (r.x.trim() === '' || r.y.trim() === '') continue
    const x = Number(r.x)
    const y = Number(r.y)
    if (Number.isFinite(x) && Number.isFinite(y)) out.push({ x, y })
  }
  return out
}

function recomputeAll(): void {
  const userFns: UserFunctionMap = {}
  for (const item of items.value) {
    if (item.kind !== 'expression') continue
    const entry = item.data
    entry.error = null
    entry.numericValue = null
    entry.compiled = null
    if (!entry.raw.trim()) continue

    try {
      const compiled = parseAndCompile(entry.raw, userFns)
      entry.compiled = compiled
      if (compiled.kind === 'function_def') {
        userFns[compiled.name] = compiled.fn
      } else if (compiled.kind === 'numeric') {
        entry.numericValue = compiled.value
      }
    } catch (err: any) {
      entry.error = err?.message ?? 'Invalid expression'
    }
  }
  draw()
}

const renderables = computed<RenderableItem[]>(() => {
  const out: RenderableItem[] = []
  for (const item of items.value) {
    if (item.kind === 'expression') {
      const e = item.data
      if (!e.visible || !e.compiled) continue
      if (e.compiled.kind === 'explicit' || e.compiled.kind === 'function_def') {
        out.push({
          kind: 'explicit',
          id: e.id,
          color: e.color,
          fn: e.compiled.fn,
          inequality: e.compiled.inequality,
          domain: e.compiled.domain,
        })
      } else if (e.compiled.kind === 'implicit_linear') {
        out.push({
          kind: 'implicit_linear',
          id: e.id,
          color: e.color,
          a: e.compiled.a,
          b: e.compiled.b,
          c: e.compiled.c,
          inequality: e.compiled.inequality,
          domain: e.compiled.domain,
        })
      }
    } else {
      const t = item.data
      if (!t.visible) continue
      const pts = validPoints(t)
      if (pts.length > 0) {
        out.push({ kind: 'scatter', id: t.id, color: t.color, points: pts })
      }
      if (t.regression) {
        out.push({
          kind: 'explicit',
          id: `${t.id}_reg`,
          color: t.color,
          fn: t.regression.evaluate,
          inequality: null,
          domain: null,
        })
        if (t.showResiduals && pts.length > 0) {
          const resPts = pts.map((p) => ({
            x: p.x,
            y: p.y - t.regression!.evaluate(p.x),
          }))
          out.push({
            kind: 'scatter',
            id: `${t.id}_res`,
            color: '#0f172a',
            points: resPts,
          })
        }
      }
    }
  }
  return out
})

function draw(): void {
  const canvas = canvasRef.value
  if (!canvas) return
  const rect = canvas.getBoundingClientRect()
  if (rect.width === 0 || rect.height === 0) return

  const dpr = window.devicePixelRatio || 1
  if (
    canvas.width !== Math.round(rect.width * dpr) ||
    canvas.height !== Math.round(rect.height * dpr)
  ) {
    canvas.width = Math.round(rect.width * dpr)
    canvas.height = Math.round(rect.height * dpr)
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  keyPoints.value = computeKeyPoints(renderables.value, viewport)
  renderGraph(ctx, rect.width, rect.height, viewport, renderables.value, trace.value, keyPoints.value)
}

// Canvas Pan / Zoom / Trace
function onCanvasPointerDown(e: PointerEvent): void {
  panState.value = { startX: e.clientX, startY: e.clientY, origVp: { ...viewport } }
  ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
}

function onCanvasPointerMove(e: PointerEvent): void {
  const canvas = canvasRef.value
  if (!canvas) return
  const rect = canvas.getBoundingClientRect()

  if (panState.value) {
    const dxPx = e.clientX - panState.value.startX
    const dyPx = e.clientY - panState.value.startY
    const { origVp } = panState.value
    const xSpan = origVp.xMax - origVp.xMin
    const ySpan = origVp.yMax - origVp.yMin
    viewport.xMin = origVp.xMin - (dxPx / rect.width) * xSpan
    viewport.xMax = origVp.xMax - (dxPx / rect.width) * xSpan
    viewport.yMin = origVp.yMin + (dyPx / rect.height) * ySpan
    viewport.yMax = origVp.yMax + (dyPx / rect.height) * ySpan
    trace.value = null
    draw()
    return
  }

  const mousePxX = e.clientX - rect.left
  const mousePxY = e.clientY - rect.top
  const toScreenX = (x: number) => ((x - viewport.xMin) / (viewport.xMax - viewport.xMin)) * rect.width
  const toScreenY = (y: number) =>
    rect.height - ((y - viewport.yMin) / (viewport.yMax - viewport.yMin)) * rect.height

  // 1. Snap to nearest key point (intercept / intersection) within 14px
  const snapRadiusPx = 14
  let snapped: TracePoint | null = null
  let bestPxDist = snapRadiusPx
  for (const kp of keyPoints.value) {
    const dist = Math.hypot(toScreenX(kp.x) - mousePxX, toScreenY(kp.y) - mousePxY)
    if (dist < bestPxDist) {
      bestPxDist = dist
      snapped = { x: kp.x, y: kp.y, color: '#0f172a' }
    }
  }
  if (snapped) {
    trace.value = snapped
    draw()
    return
  }

  // 2. Otherwise trace nearest explicit curve
  const mouseX =
    viewport.xMin + (mousePxX / rect.width) * (viewport.xMax - viewport.xMin)
  const mouseY =
    viewport.yMax - (mousePxY / rect.height) * (viewport.yMax - viewport.yMin)
  let best: TracePoint | null = null
  let bestDist = Infinity
  for (const r of renderables.value) {
    if (r.kind !== 'explicit') continue
    const y = r.fn(mouseX)
    if (!Number.isFinite(y)) continue
    const dist = Math.abs(y - mouseY)
    if (dist < bestDist) {
      bestDist = dist
      best = { x: mouseX, y, color: r.color }
    }
  }
  const threshold = (viewport.yMax - viewport.yMin) * 0.08
  trace.value = best && bestDist < threshold ? best : null
  draw()
}

function onCanvasPointerUp(): void {
  panState.value = null
}

function onCanvasPointerLeave(): void {
  trace.value = null
  panState.value = null
  draw()
}

function onCanvasWheel(e: WheelEvent): void {
  e.preventDefault()
  const canvas = canvasRef.value
  if (!canvas) return
  const rect = canvas.getBoundingClientRect()
  const factor = e.deltaY > 0 ? 1.15 : 1 / 1.15
  const cx =
    viewport.xMin + ((e.clientX - rect.left) / rect.width) * (viewport.xMax - viewport.xMin)
  const cy =
    viewport.yMax - ((e.clientY - rect.top) / rect.height) * (viewport.yMax - viewport.yMin)
  viewport.xMin = cx + (viewport.xMin - cx) * factor
  viewport.xMax = cx + (viewport.xMax - cx) * factor
  viewport.yMin = cy + (viewport.yMin - cy) * factor
  viewport.yMax = cy + (viewport.yMax - cy) * factor
  draw()
}

function resetView(): void {
  Object.assign(viewport, DEFAULT_VIEWPORT)
  draw()
}

// Item Actions
function addExpression(raw = ''): string {
  const newId = genId()
  items.value.push({
    kind: 'expression',
    data: {
      id: newId,
      raw,
      color: EXPR_PALETTE[items.value.length % EXPR_PALETTE.length]!,
      visible: true,
      error: null,
      numericValue: null,
      compiled: null,
    },
  })
  if (raw) recomputeAll()
  return newId
}

function updateRaw(entry: ExpressionEntry, raw: string): void {
  entry.raw = raw
  const last = items.value[items.value.length - 1]
  if (last && last.kind === 'expression' && last.data.id === entry.id && raw.trim() !== '') {
    addExpression()
  }
  recomputeAll()
}

async function handleExpressionEnter(currentId: string): Promise<void> {
  const idx = items.value.findIndex((i) => i.data.id === currentId)
  const next = items.value[idx + 1]

  if (next && next.kind === 'expression' && next.data.raw.trim() === '') {
    await nextTick()
    exprRowRefs.get(next.data.id)?.focus()
    return
  }

  const newId = genId()
  items.value.splice(idx + 1, 0, {
    kind: 'expression',
    data: {
      id: newId,
      raw: '',
      color: EXPR_PALETTE[items.value.length % EXPR_PALETTE.length]!,
      visible: true,
      error: null,
      numericValue: null,
      compiled: null,
    },
  })
  await nextTick()
  exprRowRefs.get(newId)?.focus()
}

function toggleItemVisible(item: CalcItem): void {
  item.data.visible = !item.data.visible
  draw()
}

function cycleColor(entry: ExpressionEntry): void {
  const idx = EXPR_PALETTE.indexOf(entry.color as (typeof EXPR_PALETTE)[number])
  entry.color = EXPR_PALETTE[(idx + 1) % EXPR_PALETTE.length]!
  draw()
}

function removeItem(id: string): void {
  items.value = items.value.filter((i) => i.data.id !== id)
  if (items.value.length === 0) {
    addExpression()
  }
  recomputeAll()
}

function addTable(): void {
  const tableCount = items.value.filter((i) => i.kind === 'table').length + 1
  items.value.push({
    kind: 'table',
    data: {
      id: genId(),
      name: `Table ${tableCount}`,
      color: EXPR_PALETTE[items.value.length % EXPR_PALETTE.length]!,
      visible: true,
      rows: [{ x: '', y: '' }],
      model: null,
      regression: null,
      showResiduals: false,
    },
  })
  draw()
}

function updateTableRegression(table: TableEntry): void {
  const pts = validPoints(table)
  table.regression = table.model ? fitRegression(pts, table.model) : null
  draw()
}

function setTableModel(table: TableEntry, model: RegressionModel | null): void {
  table.model = model
  updateTableRegression(table)
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) requestAnimationFrame(draw)
  },
)

onMounted(() => {
  document.addEventListener('mousedown', onClickOutsideAddMenu)
  window.addEventListener('resize', clampPosition)
  recomputeAll()
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onClickOutsideAddMenu)
  window.removeEventListener('resize', clampPosition)
  stopDrag()
  stopResize()
})
</script>

<template>
  <section
    v-show="open"
    class="calc-window"
    :style="{
      left: `${pos.x}px`,
      top: `${pos.y}px`,
      width: `${size.w}px`,
      height: `${size.h}px`,
    }"
  >
    <header class="calc-titlebar" @pointerdown="startDrag">
      <span class="calc-title">Graphing Calculator</span>
      <div class="calc-title-actions" @pointerdown.stop>
        <button type="button" class="tb-btn" @click="resetView">Reset View</button>
        <button type="button" class="tb-btn" @click="emit('close')">Hide</button>
      </div>
    </header>

    <div class="calc-body">
      <aside class="calc-sidebar">
        <div class="sidebar-toolbar">
          <div ref="addMenuRef" class="add-item-wrap">
            <button
              type="button"
              class="add-plus-btn"
              :class="{ open: addMenuOpen }"
              aria-haspopup="menu"
              :aria-expanded="addMenuOpen"
              title="Add item"
              @click="addMenuOpen = !addMenuOpen"
            >
              +
            </button>

            <div v-if="addMenuOpen" class="add-popover" role="menu">
              <button
                type="button"
                class="add-popover-item"
                role="menuitem"
                @click="handleAddExpression"
              >
                <span class="add-icon-math"><em>f</em>(<em>x</em>)</span>
                <span>expression</span>
              </button>

              <button
                type="button"
                class="add-popover-item"
                role="menuitem"
                @click="handleAddTable"
              >
                <svg class="add-icon-svg" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
                  <rect x="2" y="3" width="16" height="14" rx="1" fill="none" stroke="currentColor" stroke-width="1.3" />
                  <rect x="2" y="3" width="16" height="4" fill="currentColor" />
                  <line x1="10" y1="7" x2="10" y2="17" stroke="currentColor" stroke-width="1.2" />
                  <line x1="2" y1="10.5" x2="18" y2="10.5" stroke="currentColor" stroke-width="1" />
                  <line x1="2" y1="13.8" x2="18" y2="13.8" stroke="currentColor" stroke-width="1" />
                </svg>
                <span>table</span>
              </button>
            </div>
          </div>
        </div>

        <div class="sidebar-scroll">
          <template v-for="item in items" :key="item.data.id">
            <ExpressionRow
              v-if="item.kind === 'expression'"
              :ref="(el) => setExprRowRef(item.data.id, el)"
              :entry="item.data"
              @update:raw="updateRaw(item.data, $event)"
              @focus-field="onFocusMathField"
              @enter="handleExpressionEnter(item.data.id)"
              @toggle-visible="toggleItemVisible(item)"
              @cycle-color="cycleColor(item.data)"
              @remove="removeItem(item.data.id)"
            />
            <DataTablePanel
              v-else
              :table="item.data"
              @update-cell="(r, ax, v) => { item.data.rows[r]![ax] = v; updateTableRegression(item.data) }"
              @add-row="item.data.rows.push({ x: '', y: '' })"
              @remove-row="(r) => { item.data.rows.splice(r, 1); updateTableRegression(item.data) }"
              @set-model="(m) => setTableModel(item.data, m)"
              @toggle-residuals="item.data.showResiduals = !item.data.showResiduals; draw()"
              @copy-equation="(eq) => addExpression(eq)"
              @remove-table="removeItem(item.data.id)"
            />
          </template>
        </div>
      </aside>

      <div class="calc-canvas-wrap">
        <canvas
          ref="canvasRef"
          class="calc-canvas"
          @pointerdown="onCanvasPointerDown"
          @pointermove="onCanvasPointerMove"
          @pointerup="onCanvasPointerUp"
          @pointerleave="onCanvasPointerLeave"
          @wheel="onCanvasWheel"
        />
      </div>
    </div>

    <CalculatorKeyboard
      :open="showKeyboard"
      @toggle="toggleKeyboard"
      @insert="kbInsert"
      @backspace="kbBackspace"
      @move-cursor="kbMoveCursor"
      @enter="kbEnter"
    />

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

.calc-title-actions {
  display: flex;
  gap: 0.4rem;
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

.calc-body {
  flex: 1;
  display: flex;
  min-height: 0;
}

.calc-sidebar {
  width: 260px;
  display: flex;
  flex-direction: column;
  background: #f8fafc;
  border-right: 1px solid #e2e8f0;
  user-select: text;
}

.sidebar-toolbar {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.45rem 0.5rem;
  background: #f1f5f9;
  border-bottom: 1px solid #e2e8f0;
}

.add-item-wrap {
  position: relative;
  display: inline-block;
}

.add-plus-btn {
  width: 38px;
  height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 5px;
  background: #e2e4e7;
  color: #333333;
  font-size: 1.7rem;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  padding: 0 0 2px;
}

.add-plus-btn:hover,
.add-plus-btn.open {
  background: #d5d8dc;
}

.add-popover {
  position: absolute;
  top: calc(100% + 9px);
  left: 0;
  z-index: 40;
  min-width: 158px;
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.16);
  padding: 0.35rem 0;
  display: flex;
  flex-direction: column;
}

.add-popover::before,
.add-popover::after {
  content: '';
  position: absolute;
  width: 0;
  height: 0;
  border-style: solid;
}

.add-popover::before {
  top: -8px;
  left: 12px;
  border-width: 0 8px 8px 8px;
  border-color: transparent transparent #cbd5e1 transparent;
}

.add-popover::after {
  top: -7px;
  left: 13px;
  border-width: 0 7px 7px 7px;
  border-left-color: transparent;
  border-right-color: transparent;
  border-bottom-color: #ffffff;
}

.add-popover-item {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  width: 100%;
  padding: 0.55rem 0.9rem;
  border: none;
  background: transparent;
  color: #64748b;
  font-size: 0.95rem;
  text-align: left;
  cursor: pointer;
}

.add-popover-item:hover {
  background: #f1f5f9;
  color: #0f172a;
}

.add-icon-math {
  width: 24px;
  text-align: center;
  font-family: 'Times New Roman', Georgia, serif;
  font-size: 1.05rem;
  font-weight: 700;
  color: #475569;
}

.add-icon-svg {
  width: 24px;
  color: #64748b;
  flex-shrink: 0;
}

.sidebar-scroll {
  flex: 1;
  overflow-y: auto;
}

.calc-canvas-wrap {
  flex: 1;
  position: relative;
  min-width: 0;
  background: #ffffff;
}

.calc-canvas {
  width: 100%;
  height: 100%;
  display: block;
  cursor: crosshair;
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
