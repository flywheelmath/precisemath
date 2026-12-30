// src/services/itemApi.ts
import api from '@/services/api';

export interface BilingualText {
  en: string;
  es: string;
  [key: string]: string;
}

export interface StandardChip {
  code: string;
  grade_level_code: string;
  category_code: string;
  domain_code: string;
  description: string;
}

export interface StandardGraph {
  code: string;
  prerequisites: Array<{ source_id: string; relationship: string }>;
  unlocks: Array<{ target_id: string; relationship: string }>;
}

export interface Topic {
  id: number;
  name: string;
}

export interface Skill {
  id: number;
  topic: number;
  topic_name: string;
  name: string;
}

export interface TopicTreeNode extends Topic {
  skills: Skill[];
}

export interface ItemRecord {
  id: string;
  stimulus: Partial<BilingualText>;
  prompt: BilingualText;
  options: unknown[];
  supported_interaction_types: string[];
  correct_response: Record<string, unknown>;
  standards: string[];
  skills: number[];
  skill_details: Skill[];
  created_at: string;
}

export interface ItemWritePayload {
  stimulus?: Partial<BilingualText>;
  prompt: BilingualText;
  options?: unknown[];
  supported_interaction_types?: string[];
  correct_response?: Record<string, unknown>;
  standards?: string[];
  skills?: number[];
}

export interface ItemFilterParams {
  q?: string;
  topic?: string | string[];
  skill?: (string | number)[] | string | number;
  standard?: string | string[];
}

export const INTERACTION_TYPE_OPTIONS = [
  { value: 'mc', label: 'Multiple Choice', defaultStrategy: 'exact' },
  { value: 'sata', label: 'Select All That Apply', defaultStrategy: 'exact_set' },
  { value: 'numerical', label: 'Numerical Input', defaultStrategy: 'numeric' },
  { value: 'constructed_response', label: 'Constructed Response', defaultStrategy: 'manual' },
  { value: 'graph_parabola', label: 'Graph: Parabola', defaultStrategy: 'exact' },
  { value: 'graph_transformation', label: 'Graph: Transformation', defaultStrategy: 'exact' },
  { value: 'graph_system_ineq', label: 'Graph: System of Inequalities', defaultStrategy: 'exact' },
  { value: 'graph_one_var_ineq', label: 'Graph: One-Variable Inequality', defaultStrategy: 'exact' },
] as const;

export type InteractionTypeValue = (typeof INTERACTION_TYPE_OPTIONS)[number]['value'];

export const INTERACTION_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  INTERACTION_TYPE_OPTIONS.map((t) => [t.value, t.label]),
);

export function interactionTypeLabel(value: string): string {
  return INTERACTION_TYPE_LABELS[value] ?? value;
}

export function defaultStrategyFor(interactionType: string): string {
  return (
    INTERACTION_TYPE_OPTIONS.find((t) => t.value === interactionType)?.defaultStrategy ??
    'exact'
  );
}

function toCsv(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (Array.isArray(value)) {
    const cleaned = value.map(String).map((v) => v.trim()).filter(Boolean);
    return cleaned.length ? cleaned.join(',') : null;
  }
  const s = String(value).trim();
  return s ? s : null;
}

function buildItemParams(params: ItemFilterParams = {}): Record<string, string> {
  const out: Record<string, string> = {};
  if (params.q?.trim()) out.q = params.q.trim();

  const topic = toCsv(params.topic);
  if (topic) out.topic = topic;

  const skill = toCsv(params.skill);
  if (skill) out.skill = skill;

  const standard = toCsv(params.standard);
  if (standard) out.standard = standard;

  return out;
}

export const standardsApi = {
  async list(params?: { domain?: string }): Promise<StandardChip[]> {
    const { data } = await api.get<StandardChip[]>('/standards/', {
      params: params?.domain ? { domain: params.domain } : undefined,
    });
    return data;
  },

  async graph(code: string): Promise<StandardGraph> {
    const { data } = await api.get<StandardGraph>(
      `/standards/${encodeURIComponent(code)}/graph/`,
    );
    return data;
  },
};

export const taxonomyApi = {
  async getTree(): Promise<TopicTreeNode[]> {
    const { data } = await api.get<TopicTreeNode[]>('/engine/topics/tree/');
    return data;
  },

  async listTopics(): Promise<Topic[]> {
    const { data } = await api.get<Topic[]>('/engine/topics/');
    return data;
  },

  async createTopic(name: string): Promise<Topic> {
    const { data } = await api.post<Topic>('/engine/topics/', { name: name.trim() });
    return data;
  },

  async listSkills(topicId?: number): Promise<Skill[]> {
    const { data } = await api.get<Skill[]>('/engine/skills/', {
      params: topicId !== undefined ? { topic: topicId } : undefined,
    });
    return data;
  },

  async createSkill(topicId: number, name: string): Promise<Skill> {
    const { data } = await api.post<Skill>('/engine/skills/', {
      topic: topicId,
      name: name.trim(),
    });
    return data;
  },
};

export const itemsApi = {
  async list(params: ItemFilterParams = {}): Promise<ItemRecord[]> {
    const { data } = await api.get<ItemRecord[]>('/engine/items/', {
      params: buildItemParams(params),
    });
    return data;
  },

  async get(id: string): Promise<ItemRecord> {
    const { data } = await api.get<ItemRecord>(`/engine/items/${id}/`);
    return data;
  },

  async create(payload: ItemWritePayload): Promise<ItemRecord> {
    const { data } = await api.post<ItemRecord>('/engine/items/', payload);
    return data;
  },

  async update(id: string, payload: Partial<ItemWritePayload>): Promise<ItemRecord> {
    const { data } = await api.patch<ItemRecord>(`/engine/items/${id}/`, payload);
    return data;
  },

  async remove(id: string): Promise<void> {
    await api.delete(`/engine/items/${id}/`);
  },

  async translate(
    text: string,
    source = 'en',
    target = 'es',
  ): Promise<{ translated: string }> {
    const { data } = await api.post<{ translated: string }>('/engine/translate/', {
      text,
      source,
      target,
    });
    return data;
  },
};
