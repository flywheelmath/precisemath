import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'

export function useFloatingWindow(options?: {
  x?: number
  y?: number
  w?: number
  h?: number
  minW?: number
  minH?: number
  onResize?: () => void
}) {
  const pos = reactive({ x: options?.x ?? 80, y: options?.y ?? 80 })
  const size = reactive({ w: options?.w ?? 760, h: options?.h ?? 480 })
  const minW = options?.minW ?? 460
  const minH = options?.minH ?? 320

  const dragState = ref<{ startX: number; startY: number; origX: number; origY: number } | null>(null)
  const resizeState = ref<{ startX: number; startY: number; origW: number; origH: number } | null>(null)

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
      minW,
      Math.min(window.innerWidth - pos.x - 8, resizeState.value.origW + (e.clientX - resizeState.value.startX)),
    )
    size.h = Math.max(
      minH,
      Math.min(window.innerHeight - pos.y - 8, resizeState.value.origH + (e.clientY - resizeState.value.startY)),
    )
    options?.onResize?.()
  }

  function stopResize(): void {
    resizeState.value = null
    window.removeEventListener('pointermove', onResizeMove)
    window.removeEventListener('pointerup', stopResize)
  }

  onMounted(() => {
    window.addEventListener('resize', clampPosition)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('resize', clampPosition)
    stopDrag()
    stopResize()
  })

  return { pos, size, startDrag, startResize }
}
