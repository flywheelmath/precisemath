<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import 'mathlive'
import type { RegressionModel, TableEntry } from '../core/types'

const props = defineProps<{
  table: TableEntry
}>()

const emit = defineEmits<{
  (e: 'update-cell', rowIdx: number, axis: 'x' | 'y', value: string): void
  (e: 'add-row'): void
  (e: 'remove-row', rowIdx: number): void
  (e: 'set-model', model: RegressionModel | null): void
  (e: 'toggle-residuals'): void
  (e: 'copy-equation', equation: string): void
  (e: 'remove-table'): void
}>()

const isFocused = ref(false)
const menuOpen = ref(false)
const xInputRefs = ref<(HTMLInputElement | null)[]>([])

const MODELS: { value: RegressionModel; label: string }[] = [
  { value: 'linear', label: 'Linear regression' },
  { value: 'quadratic', label: 'Quadratic regression' },
  { value: 'cubic', label: 'Cubic regression' },
  { value: 'quartic', label: 'Quartic regression' },
  { value: 'exponential', label: 'Exponential regression' },
]

function setXRef(el: unknown, idx: number): void {
  xInputRefs.value[idx] = (el as HTMLInputElement | null) ?? null
}

function residualForRow(row: { x: string; y: string }): string {
  if (!props.table.regression) return ''
  if (row.x.trim() === '' || row.y.trim() === '') return ''
  const x = Number(row.x)
  const y = Number(row.y)
  if (!Number.isFinite(x) || !Number.isFinite(y)) return ''
  const e = y - props.table.regression.evaluate(x)
  if (!Number.isFinite(e)) return ''
  const rounded = Number(e.toFixed(4))
  return Object.is(rounded, -0) || Math.abs(rounded) < 1e-9 ? '0' : rounded.toString()
}

function onCellInput(idx: number, axis: 'x' | 'y', value: string): void {
  emit('update-cell', idx, axis, value)
  if (idx === props.table.rows.length - 1 && value.trim() !== '') {
    emit('add-row')
  }
}

async function handleEnter(): Promise<void> {
  const emptyIdx = props.table.rows.findIndex(
    (r) => r.x.trim() === '' && r.y.trim() === '',
  )
  if (emptyIdx !== -1) {
    xInputRefs.value[emptyIdx]?.focus()
    return
  }
  emit('add-row')
  await nextTick()
  xInputRefs.value[props.table.rows.length - 1]?.focus()
}

function chooseModel(model: RegressionModel | null): void {
  emit('set-model', model)
  menuOpen.value = false
}

onMounted(() => {
  nextTick(() => xInputRefs.value[0]?.focus())
})
</script>

<template>
  <div
    class="bivariate-table-row"
    :class="{ 'is-focused': isFocused }"
    @focusin="isFocused = true"
    @focusout="isFocused = false"
  >
    <div class="row-gutter">
      <button
        type="button"
        class="reg-icon-btn"
        :class="{ active: table.model !== null }"
        title="Regression"
        @click="menuOpen = !menuOpen"
      >
        <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
          <line x1="2" y1="18" x2="18" y2="18" stroke="currentColor" stroke-width="1.2" />
          <line x1="2" y1="18" x2="2" y2="2" stroke="currentColor" stroke-width="1.2" />
          <circle cx="5.5" cy="14" r="1.4" fill="currentColor" />
          <circle cx="9.5" cy="10" r="1.4" fill="currentColor" />
          <circle cx="13" cy="8.5" r="1.4" fill="currentColor" />
          <circle cx="16.5" cy="4.5" r="1.4" fill="currentColor" />
          <line x1="3.5" y1="15.5" x2="17.5" y2="4" stroke="#2563eb" stroke-width="1.5" />
        </svg>
      </button>

      <div v-if="menuOpen" class="reg-menu">
        <button
          type="button"
          class="reg-menu-item"
          :class="{ selected: table.model === null }"
          @click="chooseModel(null)"
        >
          None
        </button>
        <button
          v-for="m in MODELS"
          :key="m.value"
          type="button"
          class="reg-menu-item"
          :class="{ selected: table.model === m.value }"
          @click="chooseModel(m.value)"
        >
          {{ m.label }}
        </button>
      </div>
    </div>

    <div class="table-body">
      <table class="bivariate-table">
        <thead>
          <tr>
            <th class="math-hdr"><em>x</em><sub>1</sub></th>
            <th class="math-hdr">
              <span class="hdr-dot" :style="{ backgroundColor: table.color }" />
              <em>y</em><sub>1</sub>
            </th>
            <th v-if="table.showResiduals && table.regression" class="math-hdr">
              <span class="hdr-dot" style="background-color: #0f172a" />
              <em>e</em><sub>1</sub>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, idx) in table.rows" :key="idx">
            <td>
              <input
                :ref="(el) => setXRef(el, idx)"
                class="cell-input"
                type="number"
                step="any"
                :value="row.x"
                @input="onCellInput(idx, 'x', ($event.target as HTMLInputElement).value)"
                @keydown.enter.prevent="handleEnter"
              />
            </td>
            <td>
              <input
                class="cell-input"
                type="number"
                step="any"
                :value="row.y"
                @input="onCellInput(idx, 'y', ($event.target as HTMLInputElement).value)"
                @keydown.enter.prevent="handleEnter"
              />
            </td>
            <td v-if="table.showResiduals && table.regression" class="residual-cell">
              {{ residualForRow(row) }}
            </td>
          </tr>
        </tbody>
      </table>

      <div v-if="table.regression" class="reg-readout">
        <div class="reg-eq-header">
          <span class="reg-label">EQUATION</span>
          <button
            type="button"
            class="copy-btn"
            title="Copy equation to expression row"
            @click="emit('copy-equation', table.regression.equation)"
          >
            Copy
          </button>
        </div>

        <math-field
          class="ro-mathfield"
          read-only="true"
          math-virtual-keyboard-policy="manual"
          :value="table.regression.latexEquation"
        />

        <div class="reg-stats-grid">
          <div class="stat-col">
            <span class="reg-label">STATISTICS</span>
            <math-field
              class="ro-mathfield stat-mf"
              read-only="true"
              math-virtual-keyboard-policy="manual"
              :value="`R^2 = ${Number(table.regression.r2.toFixed(4))}`"
            />
            <math-field
              v-if="table.regression.r !== null"
              class="ro-mathfield stat-mf"
              read-only="true"
              math-virtual-keyboard-policy="manual"
              :value="`r = ${Number(table.regression.r.toFixed(4))}`"
            />
          </div>

          <div class="stat-col">
            <span class="reg-label">RESIDUALS</span>
            <div class="res-action">
              <span class="res-label"><em>e</em><sub>1</sub></span>
              <button
                type="button"
                class="res-plot-btn"
                :class="{ active: table.showResiduals }"
                @click="emit('toggle-residuals')"
              >
                {{ table.showResiduals ? 'hide' : 'plot' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <button type="button" class="row-remove" title="Remove table" @click="emit('remove-table')">
      ×
    </button>
  </div>
</template>

<style scoped>
.bivariate-table-row {
  display: flex;
  align-items: stretch;
  background: #ffffff;
  border-bottom: 1px solid #e5e7eb;
}

.bivariate-table-row.is-focused {
  box-shadow: inset 0 1px 0 #2563eb, inset 0 -1px 0 #2563eb;
}

.row-gutter {
  position: relative;
  width: 34px;
  flex-shrink: 0;
  background: #f1f5f9;
  border-right: 1px solid #e5e7eb;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-top: 0.45rem;
}

.bivariate-table-row.is-focused .row-gutter {
  background: #2563eb;
  border-right-color: #2563eb;
}

.reg-icon-btn {
  width: 22px;
  height: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  color: #334155;
  cursor: pointer;
  padding: 0;
}

.reg-icon-btn.active {
  border-color: #2563eb;
  background: #eff6ff;
  color: #1d4ed8;
}

.reg-menu {
  position: absolute;
  top: 32px;
  left: 4px;
  z-index: 30;
  min-width: 118px;
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.14);
  padding: 0.2rem;
  display: flex;
  flex-direction: column;
}

.reg-menu-item {
  text-align: left;
  background: transparent;
  border: none;
  border-radius: 4px;
  padding: 0.3rem 0.5rem;
  font-size: 0.8rem;
  color: #111827;
  cursor: pointer;
}

.reg-menu-item:hover {
  background: #f3f4f6;
}

.reg-menu-item.selected {
  background: #eff6ff;
  color: #1d4ed8;
  font-weight: 600;
}

.table-body {
  flex: 1;
  min-width: 0;
  padding: 0.35rem 0.4rem 0.5rem;
}

.bivariate-table {
  width: 100%;
  border-collapse: collapse;
}

.math-hdr {
  font-family: 'Times New Roman', Georgia, serif;
  font-size: 0.95rem;
  font-weight: 400;
  color: #111827;
  padding: 0.25rem 0.35rem;
  border-bottom: 1.5px solid #334155;
  text-align: center;
}

.math-hdr + .math-hdr {
  border-left: 1px solid #94a3b8;
}

.hdr-dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  margin-right: 0.25rem;
  vertical-align: middle;
}

.bivariate-table td {
  padding: 0;
  border-bottom: 1px solid #e2e8f0;
}

.bivariate-table td + td {
  border-left: 1px solid #cbd5e1;
}

.cell-input {
  width: 100%;
  box-sizing: border-box;
  border: 1.5px solid transparent;
  background: transparent;
  text-align: center;
  font-family: 'Times New Roman', Georgia, serif;
  font-size: 0.95rem;
  color: #111827;
  padding: 0.3rem 0.25rem;
  -moz-appearance: textfield;
}

.cell-input::-webkit-outer-spin-button,
.cell-input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.cell-input:focus {
  outline: none;
  border-color: #2563eb;
  background: #eff6ff;
}

.residual-cell {
  background: #f1f5f9;
  text-align: center;
  font-family: 'Times New Roman', Georgia, serif;
  font-size: 0.92rem;
  color: #334155;
  padding: 0.3rem 0.25rem;
}

.reg-readout {
  margin-top: 0.5rem;
  padding-top: 0.4rem;
  border-top: 1px solid #e2e8f0;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.reg-eq-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.reg-label {
  font-size: 0.65rem;
  letter-spacing: 0.05em;
  color: #64748b;
  font-weight: 600;
}

.ro-mathfield {
  border: none;
  background: transparent;
  font-size: 0.92rem;
  color: #0f172a;
  padding: 0;
  pointer-events: none;
}

.ro-mathfield::part(virtual-keyboard-toggle),
.ro-mathfield::part(menu-toggle) {
  display: none;
}

.stat-mf {
  font-size: 0.86rem;
}

.reg-stats-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
  margin-top: 0.2rem;
}

.stat-col {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.res-action {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}

.res-label {
  font-family: 'Times New Roman', Georgia, serif;
  font-size: 0.9rem;
  color: #0f172a;
}

.res-plot-btn,
.copy-btn {
  background: #f1f5f9;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  color: #334155;
  font-size: 0.72rem;
  padding: 0.12rem 0.45rem;
  cursor: pointer;
}

.res-plot-btn.active {
  background: #0f172a;
  border-color: #0f172a;
  color: #ffffff;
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
  padding-top: 0.35rem;
  align-self: flex-start;
}

.row-remove:hover {
  color: #64748b;
}
</style>
