import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import {
  evaluateExamViolation,
  type ExamLockPolicy,
  type ExamViolationEvent,
} from '@/domain/examLockPolicy'

export interface UseExamLockOptions {
  policy: Ref<ExamLockPolicy>
  isActive: Ref<boolean>
  onLock: (reason: string) => void | Promise<void>
}

export function useExamLock({ policy, isActive, onLock }: UseExamLockOptions) {
  const isFullscreen = ref(Boolean(document.fullscreenElement))
  let hasTriggered = false

  function trigger(event: ExamViolationEvent): void {
    if (hasTriggered) return
    const decision = evaluateExamViolation(policy.value, event, isActive.value)
    if (!decision.shouldLock) return
    hasTriggered = true
    void onLock(decision.reason)
  }

  function handleVisibilityChange(): void {
    if (document.visibilityState === 'hidden') {
      trigger('visibility_hidden')
    }
  }

  function handleWindowBlur(): void {
    trigger('window_blur')
  }

  function handlePageHide(): void {
    trigger('page_hide')
  }

  function handleFullscreenChange(): void {
    const nowFullscreen = Boolean(document.fullscreenElement)
    const exited = isFullscreen.value && !nowFullscreen
    isFullscreen.value = nowFullscreen
    if (exited) {
      trigger('fullscreen_exit')
    }
  }

  async function requestFullscreen(): Promise<void> {
    if (document.fullscreenElement) return
    try {
      await document.documentElement.requestFullscreen()
      isFullscreen.value = true
    } catch {
      // Browser blocked fullscreen (no user gesture or unsupported); policy handles enforcement.
    }
  }

  function resetLatch(): void {
    hasTriggered = false
  }

  onMounted(() => {
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('blur', handleWindowBlur)
    window.addEventListener('pagehide', handlePageHide)
    document.addEventListener('fullscreenchange', handleFullscreenChange)
  })

  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    window.removeEventListener('blur', handleWindowBlur)
    window.removeEventListener('pagehide', handlePageHide)
    document.removeEventListener('fullscreenchange', handleFullscreenChange)
  })

  return {
    isFullscreen,
    requestFullscreen,
    resetLatch,
  }
}
