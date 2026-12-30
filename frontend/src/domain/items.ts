import type { SupportedLocale } from '@/i18n';
import type { LocalizedText } from '@/utils/localizeContent';

export type InteractionType =
  | 'mc'
  | 'sata'
  | 'numerical'
  | 'constructed_response';

export type CalculatorType = 'four_function' | 'scientific' | 'graphing';

export interface ItemChoice {
  id: string;
  label?: LocalizedText | string;
  text?: LocalizedText | string;
}

export interface AssessmentItemDTO {
  id: string;
  assessment_item_id: string;
  order: number;
  interaction_type: InteractionType;
  calculators?: CalculatorType[];
  stimulus: LocalizedText | Record<string, unknown> | string;
  prompt: LocalizedText | string;
  options: ItemChoice[];
  max_points: number;
}

export type PlayerResponsePayload =
  | { type: 'mc'; choice_id: string | null }
  | { type: 'sata'; choice_ids: string[] }
  | { type: 'numerical'; value: string }
  | { type: 'constructed_response'; text: string }
  | { type: 'graph'; data: Record<string, unknown> };

export interface ItemRendererProps {
  item: AssessmentItemDTO;
  modelValue: PlayerResponsePayload | null;
  locale: SupportedLocale;
  disabled?: boolean;
}

export type ResponseExtractor<TUiState> = (state: TUiState) => PlayerResponsePayload | null;

export function isResponseComplete(payload: PlayerResponsePayload | null | undefined): boolean {
  if (!payload) return false;
  switch (payload.type) {
    case 'mc':
      return payload.choice_id !== null && payload.choice_id !== '';
    case 'sata':
      return payload.choice_ids.length > 0;
    case 'numerical':
      return payload.value.trim().length > 0;
    case 'constructed_response':
      return payload.text.trim().length > 0;
    case 'graph':
      return Object.keys(payload.data).length > 0;
  }
}
