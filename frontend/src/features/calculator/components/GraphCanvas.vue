<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { RenderableItem } from '../renderer/canvasRenderer'
import { useGraphViewport } from '../composables/useGraphViewport'

const props = defineProps<{
  renderables: RenderableItem[]
}>()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const renderablesRef = computed(() => props.renderables)

const {
  draw,
  resetView,
  zoomBy,
  onCanvasPointerDown,
  onCanvasPointerMove,
  onCanvasPointerUp,
  onCanvasPointerLeave,
  onCanvasWheel,
} = useGraphViewport(canvasRef, renderablesRef)

watch(
  () => props.renderables,
  () => {
    requestAnimationFrame(draw)
  },
  { flush: 'post' },
)

defineExpose({ draw, resetView })
</script>

<template>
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

    <div class="canvas-controls">
      <button
        type="button"
        class="canvas-ctrl-btn"
        title="Reset view"
        aria-label="Reset view"
        @click="resetView"
      >
        <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
          <path
            d="M10 2.5L2.5 9H5v8h3.5v-5h3v5H15V9h2.5L10 2.5z"
            fill="currentColor"
          />
        </svg>
      </button>
      <button
        type="button"
        class="canvas-ctrl-btn"
        title="Zoom in"
        aria-label="Zoom in"
        @click="zoomBy(1 / 1.25)"
      >
        +
      </button>
      <button
        type="button"
        class="canvas-ctrl-btn"
        title="Zoom out"
        aria-label="Zoom out"
        @click="zoomBy(1.25)"
      >
        −
      </button>
    </div>
  </div>
</template>

<style scoped>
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

.canvas-controls {
  position: absolute;
  top: 0.6rem;
  right: 0.6rem;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  z-index: 10;
}

.canvas-ctrl-btn {
  width: 30px;
  height: 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid #cbd5e1;
  border-radius: 5px;
  color: #0f172a;
  font-size: 1.05rem;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.12);
}

.canvas-ctrl-btn:hover {
  background: #f1f5f9;
}
</style>
