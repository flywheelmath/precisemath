import api from '@/services/api';

export interface SectionSyncEntry {
  section_id: string;
  name?: string;
  teacher_ids: string[];
  player_ids: string[];
}

export interface SectionSyncResponse {
  synced: Array<{
    id: string;
    section_id: string;
    name: string;
    teacher_count: number;
    enrollment_count: number;
  }>;
  missing_player_ids: string[];
}

export interface SectionSummaryDTO {
  id: string;
  section_id: string;
  name: string;
  teacher_ids: string[];
  enrollment_count: number;
  assignment_count: number;
}

export interface SectionDetailDTO {
  id: string;
  section_id: string;
  name: string;
  teacher_ids: string[];
  students: Array<{
    player_id: string;
    pseudonym: string;
    identifier_hash?: string;
  }>;
}

export interface AssignmentDTO {
  id: string;
  assessment_id: string;
  section_id: string | null;
  section_external_id: string | null;
  assigned_player_ids: string[];
  opens_at: string | null;
  due_at: string | null;
  is_open: boolean;
}

export const sectionsApi = {
  async sync(sections: SectionSyncEntry[]): Promise<SectionSyncResponse> {
    const { data } = await api.post<SectionSyncResponse>('/engine/sections/sync/', {
      sections,
    });
    return data;
  },

  async list(): Promise<SectionSummaryDTO[]> {
    const { data } = await api.get<SectionSummaryDTO[]>('/engine/sections/');
    return data;
  },

  async get(sectionId: string): Promise<SectionDetailDTO> {
    const { data } = await api.get<SectionDetailDTO>(`/engine/sections/${sectionId}/`);
    return data;
  },

  async update(
    sectionId: string,
    payload: { name?: string; teacher_ids?: string[]; is_active?: boolean },
  ): Promise<SectionDetailDTO> {
    const { data } = await api.patch<SectionDetailDTO>(
      `/engine/sections/${sectionId}/`,
      payload,
    );
    return data;
  },

  async create(payload: {
    section_id?: string;
    name: string;
    term?: string;
    period?: string;
    identifier_hashes?: string[];
  }): Promise<SectionDetailDTO> {
    const { data } = await api.post<SectionDetailDTO>('/engine/sections/', payload);
    return data;
  },

  async remove(sectionId: string): Promise<void> {
    await api.delete(`/engine/sections/${sectionId}/`);
  },
};

export const assignmentsApi = {
  async list(params?: { assessment_id?: string; section_id?: string }): Promise<AssignmentDTO[]> {
    const { data } = await api.get<AssignmentDTO[]>('/engine/assignments/', { params });
    return data;
  },

  async create(payload: {
    assessment_id: string;
    section_id?: string | null;
    player_ids?: string[];
    opens_at?: string | null;
    due_at?: string | null;
    is_open?: boolean;
  }): Promise<{ id: string }> {
    const { data } = await api.post<{ id: string }>('/engine/assignments/', payload);
    return data;
  },

  async remove(assignmentId: string): Promise<void> {
    await api.delete(`/engine/assignments/${assignmentId}/`);
  },
};

export interface StudentAssignmentDTO {
  id: string;
  assessment_id: string;
  assessment_title: string | { en?: string; es?: string };
  section_name: string | null;
  opens_at: string | null;
  due_at: string | null;
  is_open: boolean;
  is_submitted: boolean;
}

export async function listMyAssignments(): Promise<StudentAssignmentDTO[]> {
  const { data } = await api.get<StudentAssignmentDTO[]>('/engine/my-assignments/');
  return data;
}
