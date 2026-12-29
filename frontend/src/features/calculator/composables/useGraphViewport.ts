import { reactive, ref, type ComputedRef, type Ref } from 'vue'
import { DEFAULT_VIEWPORT, type TracePoint, type Viewport } from '../core/types'
import {
  computeKeyPoints,
  renderGraph,
  type KeyPoint,
  type RenderableItem,
} from '../renderer/canvasRenderer'

export function useGraphViewport(
  canvasRef: Ref<HTMLCanvasElement | null>,
  renderables: ComputedRef<RenderableItem[]>,
) {
  const viewport = reactive<Viewport>({ ...DEFAULT_VIEWPORT })
  const panState = ref<{ startX: number; startY: number; origVp: Viewport } | null>(null)
  const trace = ref<TracePoint | null>(null)
  const keyPoints = ref<KeyPoint[]>([])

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
    const mouseX = viewport.xMin + (mousePxX / rect.width) * (viewport.xMax - viewport.xMin)
    const mouseY = viewport.yMax - (mousePxY / rect.height) * (viewport.yMax - viewport.yMin)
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
    const cx = viewport.xMin + ((e.clientX - rect.left) / rect.width) * (viewport.xMax - viewport.xMin)
    const cy = viewport.yMax - ((e.clientY - rect.top) / rect.height) * (viewport.yMax - viewport.yMin)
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

  function zoomBy(factor: number): void {
    const cx = (viewport.xMin + viewport.xMax) / 2
    const cy = (viewport.yMin + viewport.yMax) / 2
    viewport.xMin = cx + (viewport.xMin - cx) * factor
    viewport.xMax = cx + (viewport.xMax - cx) * factor
    viewport.yMin = cy + (viewport.yMin - cy) * factor
    viewport.yMax = cy + (viewport.yMax - cy) * factor
    draw()
  }

  return {
    viewport,
    draw,
    resetView,
    zoomBy,
    onCanvasPointerDown,
    onCanvasPointerMove,
    onCanvasPointerUp,
    onCanvasPointerLeave,
    onCanvasWheel,
  }
}
