import api from '@/services/api';
import type { AssessmentItemDTO, PlayerResponsePayload } from '@/domain/items';

export interface EngineItem {
  id: string;
  interaction_type: string;
  content: Record<string, unknown>;
  config: Record<string, unknwon>;
  max_points: number;
}

export interface StartAttemptResponse {
  attempt_id: string;
  assessment: {
    id: string;
    title: { en?: string; es?: string} | string;
    force_fullscreen: boolean;
    lock_on_exit: boolean;
    time_limit_seconds: number | null;
  };
  items: AssessmentItemDTO[];
  initial_responses?: Record<string, PlayerResponsePayload>;
  is_locked?: boolean;
  lock_reason?: string | null;
  submitted_at?: string | null;
  resume_index?: number;
}

export interface SubmitResponseResult {
  response_id: string;
  score: number;
  max_points: number;
  needs_manual_grade: boolean;
}

export async function startAttempt(
  assessmentId: string,
  language: 'en' | 'es',
): Promise<StartAttemptResponse> {
  const { data } = await api.post<StartAttemptResponse>(
    `/engine/assessments/${assessmentId}/attempts/`,
    { language },
  );
  return data;
}

export async function saveItemResponse(
  attemptId: string,
  assessmentItemId: string,
  itemId: string,
  payload: PlayerResponsePayload,
): Promise<void> {
  await api.post(`/engine/attempts/${attemptId}/responses/`, {
    assessment_item_id: assessmentItemId,
    item_id: itemId,
    payload,
  })
}

export async function submitResponse(
  attemptId: string,
  itemId: string,
  payload: Record<string, unknown>,
): Promise<SubmitResponseResult> {
  const { data } = await api.post<SubmitResponseResult>(
    `/engine/attempts/${attemptId}/response/`,
    { item_id: itemId, payload },
  );
  return data;
}


export async function submitAttempt(
  attemptId: string,
): Promise<{ attempt_id: string; submitted_at: string }> {
  const { data } = await api.post(`/engine/attempts/${attemptId}/submit/`);
  return data;
}

export async function lockAttempt(
  attemptId: string,
  reason = string,
): Promise<{ is_locked: boolean; lock_reason: string }> {
  const { data } = await api.post(`/engine/attempts/${attemptId}/lock/`, { reason });
  return data;
}


export interface AssessmentSummaryDTO {
  id: string;
  title: { en?: string; es?: string } | string;
  force_fullscreen: boolean;
  lock_on_exit: boolean;
  time_limit_seconds: number | null;
  item_count: number;
}

export async function listAssessments(): Promise<AssessmentSummaryDTO[]> {
  const { data } = await api.get<AssessmentSummaryDTO[]>('/engine/assessments/');
  return data;
}

export interface ProctorAttemptDTO {
  attempt_id: string;
  player_id: string;
  pseudonym: string;
  status: 'active' | 'locked' | 'submitted';
  is_locked: boolean;
  lock_reason: string;
  started_at: string | null;
  submitted_at: string | null;
  answered_count: number;
  total_items: number;
}

export async function listAssessmentAttempts(
  assessmentId: string,
): Promise<ProctorAttemptDTO[]> {
  const { data } = await api.get<ProctorAttemptDTO[]>(
    `/engine/assessments/${assessmentId}/attempts/list/`,
  );
  return data;
}

export async function unlockAttempt(
  attemptId: string,
): Promise<{ is_locked: boolean; lock_reason: string }> {
  const { data } = await api.post(`/engine/attempts/${attemptId}/unlock/`);
  return data;
}

export interface ManualGradeItemDTO {
  response_id: string;
  attempt_id: string;
  player_id: string;
  pseudonym: string;
  item_id: string;
  prompt: { en?: string; es?: string } | string;
  max_points: number;
  response_text: string;
  current_score: number | null;
  submitted_at: string | null;
}

export async function listManualGrades(
  assessmentId: string,
): Promise<ManualGradeItemDTO[]> {
  const { data } = await api.get<ManualGradeItemDTO[]>(
    `/engine/assessments/${assessmentId}/speed-grader/`,
  );
  return data;
}

export async function saveManualGrade(
  responseId: string,
  score: number,
  feedback?: string,
): Promise<{ response_id: string; score: number; needs_manual_grade: boolean }> {
  const { data } = await api.patch(`/engine/responses/${responseId}/grade/`, {
    score,
    ...(feedback !== undefined ? { feedback } : {}),
  });
  return data;
}

export interface AttemptGradeItemDTO {
  response_id: string | null;
  item_id: string;
  interaction_type: string;
  prompt: { en?: string; es?: string } | string;
  max_points: number;
  payload: Record<string, any> | null;
  score: number | null;
  needs_manual_grade: boolean;
  feedback: string;
}

export interface AttemptGradeDetailDTO {
  attempt_id: string;
  assessment_id: string;
  player_id: string;
  pseudonym: string;
  submitted_at: string | null;
  total_score: number;
  total_max: number;
  items: AttemptGradeItemDTO[];
}

export async function getAttemptGradeDetail(
  attemptId: string,
): Promise<AttemptGradeDetailDTO> {
  const { data } = await api.get<AttemptGradeDetailDTO>(`/engine/attempts/${attemptId}/grade-detail/`);
  return data;
}

export interface AnalyticsDTO {
  assessment_id: string
  summary: {
    count: number
    mean: number | null
    median: number | null
    min: number | null
    max: number | null
  }
  histogram: { label: string; count: number }[]
  items: {
    assessment_item_id: string
    item_id: string
    order: number
    interaction_type: string
    prompt: Record<string, string>
    max_points: number
    response_count: number
    avg_score: number | null
    pct_correct: number | null
  }[]
  attempts: {
    attempt_id: string
    player_id: string
    pseudonym?: string | null
    status: string
    answered_count: number
    total_items: number
    total_score: number | null
    total_max: number
  }[]
}

export async function getAssessmentAnalytics(assessmentId: string): Promise<AnalyticsDTO> {
  const { data } = await api.get<AnalyticsDTO>(`/engine/assessments/${assessmentId}/analytics/`)
  return data
}

export interface BuilderItemDTO {
  id: string;
  stimulus?: { en?: string; es?: string };
  prompt: { en: string; es: string };
  supported_modes: string[];
  options: { id: string; text: { en: string; es: string } }[];
  correct_response: unknown;
}

export interface CreateBuilderItemPayload {
  stimulus?: { en?: string; es?: string };
  prompt: { en: string; es: string };
  supported_modes: string[];
  options: { id: string; text: { en: string; es: string } }[];
  correct_response: unknown;
}

export interface CreateAssessmentPayload {
  title: { en: string; es: string };
  force_fullscreen: boolean;
  lock_on_exit: boolean;
  time_limit_seconds: number | null;
  items: {
    item_id: string;
    interaction_type: string;
    scoring_strategy: string;
    max_points: number;
    calculator_enabled: boolean;
  }[];
}

export async function listBuilderItems(): Promise<BuilderItemDTO[]> {
  const { data } = await api.get<BuilderItemDTO[]>('/engine/items/');
  return data;
}

export async function createBuilderItem(
  payload: CreateBuilderItemPayload,
): Promise<BuilderItemDTO> {
  const { data } = await api.post<BuilderItemDTO>('/engine/items/', payload);
  return data;
}

export async function createAssessment(
  payload: CreateAssessmentPayload,
): Promise<{ id: string; title: { en: string; es: string }; item_count: number }> {
  const { data } = await api.post('/engine/assessments/create/', payload);
  return data;
}

export async function translateText(
  text: string,
  source = 'en',
  target = 'es',
): Promise<string> {
  if (!text.trim()) return '';
  const { data } = await api.post<{ translated: string }>('/engine/translate/', {
    text,
    source,
    target,
  });
  return data.translated;
}
