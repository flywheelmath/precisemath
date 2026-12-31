<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { listAssessments, type AssessmentSummaryDTO } from '@/services/engineApi';
import {
  assignmentsApi,
  sectionsApi,
  type AssignmentDTO,
  type SectionSummaryDTO,
} from '@/services/sectionsApi';
import { useCrosswalkStore } from '@/stores/crosswalk';

const crosswalkStore = useCrosswalkStore();

const assessments = ref<AssessmentSummaryDTO[]>([]);
const sections = ref<SectionSummaryDTO[]>([]);
const assignments = ref<AssignmentDTO[]>([]);

const loading = ref(false);
const saving = ref(false);
const error = ref('');
const success = ref('');

const filterSectionId = ref('');
const filterAssessmentId = ref('');

const form = reactive({
  assessment_id: '',
  target_type: 'section' as 'section' | 'players',
  section_id: '',
  selected_player_ids: [] as string[],
  opens_at: '',
  due_at: '',
  is_open: true,
});

const assessmentById = computed(() => {
  const map = new Map<string, AssessmentSummaryDTO>();
  for (const a of assessments.value) map.set(a.id, a);
  return map;
});

const sectionById = computed(() => {
  const map = new Map<string, SectionSummaryDTO>();
  for (const s of sections.value) map.set(s.id, s);
  return map;
});

const sectionStudents = computed(() => {
  if (!form.section_id) return [];
  return crosswalkStore.getRowsForSection(form.section_id);
});

const filteredAssignments = computed(() =>
  assignments.value.filter((a) => {
    if (filterSectionId.value && a.section_id !== filterSectionId.value) return false;
    if (filterAssessmentId.value && a.assessment_id !== filterAssessmentId.value) return false;
    return true;
  }),
);

function getAssessmentTitle(id: string): string {
  const item = assessmentById.value.get(id);
  if (!item) return id.slice(0, 8);
  return typeof item.title === 'string'
    ? item.title
    : item.title?.en ?? item.title?.es ?? id.slice(0, 8);
}

function getSectionName(a: AssignmentDTO): string {
  if (!a.section_id) return 'Individual Students';
  return sectionById.value.get(a.section_id)?.name ?? a.section_external_id ?? a.section_id.slice(0, 8);
}

function formatDate(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
}

function resolveStudentLabel(playerId: string): string {
  return crosswalkStore.resolveName(playerId);
}

async function fetchAll(): Promise<void> {
  loading.value = true;
  error.value = '';
  try {
    const [aList, sList, asnList] = await Promise.all([
      listAssessments(),
      sectionsApi.list(),
      assignmentsApi.list(),
    ]);
    assessments.value = aList;
    sections.value = sList;
    assignments.value = asnList;

    if (!form.assessment_id && aList.length > 0) {
      form.assessment_id = aList[0].id;
    }
    if (!form.section_id && sList.length > 0) {
      form.section_id = sList[0].id;
    }
  } catch (err: any) {
    console.error('fetchAll failed:', err);
    error.value =
      err?.response?.data?.detail ?? err?.message ?? 'Failed to load assignments.';
  } finally {
    loading.value = false;
  }
}

async function handleCreate(): Promise<void> {
  error.value = '';
  success.value = '';

  if (!form.assessment_id) {
    error.value = 'Please select an assessment.';
    return;
  }
  if (form.target_type === 'section' && !form.section_id) {
    error.value = 'Please select a section.';
    return;
  }
  if (form.target_type === 'players' && form.selected_player_ids.length === 0) {
    error.value = 'Select at least one student.';
    return;
  }

  saving.value = true;
  try {
    const payload = {
      assessment_id: form.assessment_id,
      section_id: form.section_id || null,
      player_ids:
        form.target_type === 'players' ? form.selected_player_ids : [],
      opens_at: form.opens_at ? new Date(form.opens_at).toISOString() : null,
      due_at: form.due_at ? new Date(form.due_at).toISOString() : null,
      is_open: form.is_open,
    };

    await assignmentsApi.create(payload);
    assignments.value = await assignmentsApi.list();
    form.selected_player_ids = [];
    form.opens_at = '';
    form.due_at = '';
    success.value = 'Assignment created.';
  } catch (err: any) {
    console.error('handleCreate failed:', err);
    error.value =
      err?.response?.data?.detail ?? err?.message ?? 'Failed to create assignment.';
  } finally {
    saving.value = false;
  }
}

async function handleDelete(assignment: AssignmentDTO): Promise<void> {
  error.value = '';
  success.value = '';
  try {
    await assignmentsApi.remove(assignment.id);
    assignments.value = assignments.value.filter((a) => a.id !== assignment.id);
    success.value = 'Assignment deleted.';
  } catch (err: any) {
    console.error('handleDelete failed:', err);
    error.value =
      err?.response?.data?.detail ?? err?.message ?? 'Failed to delete assignment.';
  }
}

onMounted(fetchAll);
</script>

<template>
  <main class="pm-shell">
    <header class="pm-row-between">
      <h1>Assignments</h1>
    </header>

    <p v-if="error" class="pm-msg error">{{ error }}</p>
    <p v-if="success" class="pm-msg success">{{ success }}</p>

    <form class="pm-panel" @submit.prevent="handleCreate">
      <h2>Assign Assessment</h2>

      <div class="pm-row">
        <label class="pm-field">
          <span>Assessment</span>
          <select v-model="form.assessment_id" class="pm-input" required>
            <option v-for="a in assessments" :key="a.id" :value="a.id">
              {{ getAssessmentTitle(a.id) }} ({{ a.item_count }} items)
            </option>
          </select>
        </label>

        <label class="pm-field">
          <span>Section</span>
          <select v-model="form.section_id" class="pm-input">
            <option v-for="s in sections" :key="s.id" :value="s.id">
              {{ s.name }} ({{ s.enrollment_count }} students)
            </option>
          </select>
        </label>
      </div>

      <div class="pm-row">
        <label class="pm-field">
          <span>Assign To</span>
          <select v-model="form.target_type" class="pm-input">
            <option value="section">Entire Section</option>
            <option value="players">Specific Students</option>
          </select>
        </label>

        <label class="pm-field">
          <span>Opens At (optional)</span>
          <input v-model="form.opens_at" class="pm-input" type="datetime-local" />
        </label>

        <label class="pm-field">
          <span>Due At (optional)</span>
          <input v-model="form.due_at" class="pm-input" type="datetime-local" />
        </label>
      </div>

      <div v-if="form.target_type === 'players'" class="pm-field">
        <span>Select Students</span>
        <div v-if="sectionStudents.length" class="student-checklist">
          <label
            v-for="student in sectionStudents"
            :key="student.player_id"
            class="checkbox-row"
          >
            <input
              v-model="form.selected_player_ids"
              type="checkbox"
              :value="student.player_id"
            />
            <span>{{ resolveStudentLabel(student.player_id) }}</span>
          </label>
        </div>
        <p v-else class="pm-muted">
          No local roster found for this section.
        </p>
      </div>

      <label class="checkbox-row">
        <input v-model="form.is_open" type="checkbox" />
        <span>Open immediately</span>
      </label>

      <div class="pm-row">
        <button type="submit" class="pm-btn primary" :disabled="saving || loading">
          {{ saving ? 'Creating…' : 'Create Assignment' }}
        </button>
      </div>
    </form>

    <section class="pm-panel">
      <div class="pm-row-between">
        <h2>Active Assignments ({{ filteredAssignments.length }})</h2>
        <div class="pm-row">
          <select v-model="filterSectionId" class="pm-input">
            <option value="">All Sections</option>
            <option v-for="s in sections" :key="s.id" :value="s.id">
              {{ s.name }}
            </option>
          </select>
          <select v-model="filterAssessmentId" class="pm-input">
            <option value="">All Assessments</option>
            <option v-for="a in assessments" :key="a.id" :value="a.id">
              {{ getAssessmentTitle(a.id) }}
            </option>
          </select>
        </div>
      </div>

      <div v-if="loading" class="pm-banner">Loading assignments…</div>
      <p v-else-if="filteredAssignments.length === 0" class="pm-muted">
        No assignments match the current filter.
      </p>

      <table v-else class="assignments-table">
        <thead>
          <tr>
            <th>Assessment</th>
            <th>Section</th>
            <th>Students</th>
            <th>Opens</th>
            <th>Due</th>
            <th>Status</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="a in filteredAssignments" :key="a.id">
            <td>{{ getAssessmentTitle(a.assessment_id) }}</td>
            <td>{{ getSectionName(a) }}</td>
            <td>
              <span v-if="a.assigned_player_ids.length > 0">
                {{ a.assigned_player_ids.length }} selected
              </span>
              <span v-else class="pm-muted">All enrolled</span>
            </td>
            <td>{{ formatDate(a.opens_at) }}</td>
            <td>{{ formatDate(a.due_at) }}</td>
            <td>
              <span :class="a.is_open ? 'status-open' : 'status-closed'">
                {{ a.is_open ? 'Open' : 'Closed' }}
              </span>
            </td>
            <td>
              <button
                type="button"
                class="pm-btn small danger"
                @click="handleDelete(a)"
              >
                Delete
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </main>
</template>

<style scoped>
.student-checklist {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
  gap: 0.4rem 1rem;
  padding: 0.5rem 0;
}

.checkbox-row {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  cursor: pointer;
}

.assignments-table {
  width: 100%;
  border-collapse: collapse;
  margin-top: 0.75rem;
}

.assignments-table th,
.assignments-table td {
  text-align: left;
  padding: 0.6rem 0.5rem;
  border-bottom: 1px solid var(--pm-border, #e5e7eb);
}

.status-open {
  font-weight: 600;
}

.status-closed {
  opacity: 0.65;
}
</style>
