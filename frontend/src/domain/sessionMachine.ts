import type { AssessmentItemDTO, PlayerResponsePayload } from './items';
import { isResponseComplete } from './items';

export type SessionStatus =
  | 'idle'
  | 'loading'
  | 'active'
  | 'review'
  | 'submitting'
  | 'submitted'
  | 'locked'
  | 'error';

export interface SessionState {
  status: SessionStatus;
  attemptId: string | null;
  items: AssessmentItemDTO[];
  currentIndex: number;
  responses: Record<string, PlayerResponsePayload>;
  savingIds: Record<string, boolean>;
  errorMessage: string | null;
  lockReason: string | null;
  submittedAt: string | null;
}

export type SessionEvent =
  | { type: 'START_LOAD' }
  | {
      type: 'SESSION_LOADED';
      attemptId: string;
      items: AssessmentItemDTO[];
      initialResponses?: Record<string, PlayerResponsePayload>;
      isLocked?: boolean;
      lockReason?: string | null;
      submittedAt?: string | null;
    }
  | { type: 'LOAD_FAILED'; message: string }
  | { type: 'NAVIGATE'; index: number }
  | {
      type: 'RESPONSE_CHANGED';
      assessmentItemId: string;
      itemId: string;
      payload: PlayerResponsePayload;
    }
  | { type: 'SAVE_SUCCEEDED'; assessmentItemId: string }
  | { type: 'SAVE_FAILED'; assessmentItemId: string; message: string }
  | { type: 'OPEN_REVIEW' }
  | { type: 'BACK_TO_ITEM'; index: number }
  | { type: 'REQUEST_SUBMIT' }
  | { type: 'SUBMIT_SUCCEEDED'; submittedAt: string }
  | { type: 'SUBMIT_FAILED'; message: string }
  | { type: 'LOCK_DETECTED'; reason: string }

export type SessionEffect =
  | {
      type: 'SAVE_RESPONSE';
      attemptId: string;
      assessmentItemId: string;
      itemId: string;
      payload: PlayerResponsePayload;
    }
  | { type: 'SUBMIT_ATTEMPT'; attemptId: string }

export interface SessionTransition {
  state: SessionState;
  effects: SessionEffect[];
}

export function createInitialSessionState(): SessionState {
  return {
    status: 'idle',
    attemptId: null,
    items: [],
    currentIndex: 0,
    responses: {},
    savingIds: {},
    errorMessage: null,
    lockReason: null,
    submittedAt: null,
  }
}

export function transitionSession(
  state: SessionState,
  event: SessionEvent,
): SessionTransition {
  switch (event.type) {
    case 'START_LOAD':
      return {
        state: { ...createInitialSessionState(), status: 'loading' },
        effects: [],
      }

    case 'SESSION_LOADED': {
      const status: SessionStatus = event.isLocked
        ? 'locked'
        : event.submittedAt
          ? 'submitted'
          : 'active';

      return {
        state: {
          ...state,
          status,
          attemptId: event.attemptId,
          items: event.items,
          currentIndex: 0,
          responses: event.initialResponses ?? {},
          savingIds: {},
          errorMessage: null,
          lockReason: event.lockReason ?? null,
          submittedAt: event.submittedAt ?? null,
        },
        effects: [],
      }
    }

    case 'LOAD_FAILED':
      return {
        state: { ...state, status: 'error', errorMessage: event.message },
        effects: [],
      }

    case 'NAVIGATE': {
      if (state.status !== 'active' && state.status !== 'submitted') {
        return { state, effects: [] }
      }
      const clamped = Math.max(0, Math.min(event.index, Math.max(0, state.items.length - 1)))
      if (clamped === state.currentIndex) {
        return { state, effects: [] };
      }
      if (state.status === 'active') {
        const current = state.items[state.currentIndex];
        const resp = current ? state.responses[current.assessment_item_id] : null;
        if (!isResponseComplete(resp)) {
          return { state, effects: [] };
        }
      }
      return {
        state: { ...state, currentIndex: clamped, errorMessage: null },
        effects: [],
      }
    }

    case 'RESPONSE_CHANGED': {
      if (state.status !== 'active' || !state.attemptId) {
        return { state, effects: [] };
      }
      return {
        state: {
          ...state,
          responses: {
            ...state.responses,
            [event.assessmentItemId]: event.payload,
          },
          savingIds: {
            ...state.savingIds,
            [event.assessmentItemId]: true,
          },
          errorMessage: null,
        },
        effects: [
          {
            type: 'SAVE_RESPONSE',
            attemptId: state.attemptId,
            assessmentItemId: event.assessmentItemId,
            itemId: event.itemId,
            payload: event.payload,
          },
        ],
      }
    }

    case 'SAVE_SUCCEEDED': {
      const nextSaving = { ...state.savingIds };
      delete nextSaving[event.assessmentItemId];
      return {
        state: { ...state, savingIds: nextSaving },
        effects: [],
      };
    }

    case 'SAVE_FAILED': {
      const nextSaving = { ...state.savingIds };
      delete nextSaving[event.assessmentItemId];
      return {
        state: { ...state, savingIds: nextSaving, errorMessage: event.message },
        effects: [],
      };
    }

    case 'OPEN_REVIEW': {
      if (state.status !== 'active') {
        return { state, effects: [] }
      }
      const current = state.items[state.currentIndex];
      const resp = current ? state.responses[current.assessment_item_id] : null;
      if (!isResponseComplete(resp)) {
        return { state, effects: [] };
      }
      return {
        state: { ...state, status: 'review', errorMessage: null },
        effects: [],
      }
    }

    case 'BACK_TO_ITEM': {
      if (state.status !== 'review') {
        return { state, effects: [] };
      }
      const clamped = Math.max(0, Math.min(event.index, Math.max(0, state.items.length - 1)));
      return {
        state: { ...state, status: 'active', currentIndex: clamped, errorMessage: null },
        effects: [],
      }
    }

    case 'REQUEST_SUBMIT': {
      if (state.status !== 'review' || !state.attemptId) {
        return { state, effects: [] };
      }
      return {
        state: { ...state, status: 'submitting', errorMessage: null },
        effects: [{ type: 'SUBMIT_ATTEMPT', attemptId: state.attemptId }],
      };
    }

    case 'SUBMIT_SUCCEEDED':
      return {
        state: {
          ...state,
          status: 'submitted',
          submittedAt: event.submittedAt,
          errorMessage: null,
        },
        effects: [],
      };

    case 'SUBMIT_FAILED':
      return {
        state: {
          ...state,
          status: state.status === 'submitting' ? 'review' : state.status,
          errorMessage: event.message,
        },
        effects: [],
      }

    case 'LOCK_DETECTED':
      return {
        state: {
          ...state,
          status: 'locked',
          lockReason: event.reason,
          savingIds: {},
        },
        effects: [],
      };

    default:
      return { state, effects: [] };
  }
}
