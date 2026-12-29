export interface ExamLockPolicy {
  forceFullscreen: boolean;
  lockOnExit: boolean;
}

export type ExamViolationEvent =
  | 'visibility_hidden'
  | 'window_blur'
  | 'fullscreen_exit'
  | 'page_hide';

export interface LockDecision {
  shouldLock: boolean;
  reason: string;
}

export function evaluateExamViolation(
  policy: ExamLockPolicy,
  event: ExamViolationEvent,
  isSessionActive: boolean,
): LockDecision {
  if (!isSessionActive) {
    return { shouldLock: false, reason: '' };
  }

  switch (event) {
    case 'fullscreen_exit':
      return policy.forceFullscreen
        ? { shouldLock: true, reason: 'fullscreen_exited' }
        : { shouldLock: false, reason: '' };

    case 'visibility_hidden':
    case 'window_blur':
    case 'page_hide':
      return policy.lockOnExit
        ? { shouldLock: true, reason: event }
        : { shouldLock: false, reason: '' };
  }
}
