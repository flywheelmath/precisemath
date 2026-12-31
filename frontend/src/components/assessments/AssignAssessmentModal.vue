<script setup lang="ts">
import { ref, watch } from 'vue';
import {
  assignmentsApi,
  sectionsApi,
  type AssignmentDTO,
  type SectionSummaryDTO,
} from '@/services/sectionsApi';
import { useCrosswalkStore } from '@/stores/crosswalk';

const props = defineProps<{
  open: boolean;
  assessmentId: string;
  assessmentTitle?: string;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'updated'): void;
}>();

const crosswalk = useCrosswalkStore();

const loading = ref(false);
const saving = ref(false);
const errorMsg = ref('');
const sections = ref<SectionSummaryDTO[]>([]);
const assignments = ref<AssignmentDTO[]>([]);

const selectedSectionId = ref('');
const dueAt = ref('');
const isOpen = ref(true);

async function loadData(): Promise<void> {
  if (!props.assessmentId) return;
  loading.value = true;
  errorMsg.value = '';
  try {
    const [secList, assignList] = await Promise.all([
      sectionsApi.list(),
      assignmentsApi.list({ assessment_id: props.assessmentId }),
    ]);
    sections.value = secList;
    assignments.value = assignList;
  } catch (err: any) {
    errorMsg.value = err?.response?.data?.detail ?? 'Failed to load assignments.';
  } finally {
    loading.value = false;
  }
}

async function createAssignment(): Promise<void> {
  if (!selectedSectionId.value) return;
  saving.value = true;
  errorMsg.value = '';
  try {
    await assignmentsApi.create({
      assessment_id: props.assessmentId,
      section_id: selectedSectionId.value,
      due_at: dueAt.value ? new Date(dueAt.value).toISOString() : null,
      is_open: isOpen.value,
    });
    selectedSectionId.value = '';
    dueAt.value = '';
    await loadData();
    emit('updated');
  } catch (err: any) {
    errorMsg.value = err?.response?.data?.detail ?? 'Failed to assign assessment.';
  } finally {
    saving.value = false;
  }
}

async function removeAssignment(assignmentId: string): Promise<void> {
  errorMsg.value = '';
  try {
    await assignmentsApi.remove(assignmentId);
    await loadData();
    emit('updated');
  } catch (err: any) {
    errorMsg.value = err?.response?.data?.detail ?? 'Failed to remove assignment.';
  }
}

watch(
  () => [props.open, props.assessmentId],
  ([open]) => {
    if (open) void loadData();
  },
  { immediate: true },
);
</script>

<template>
  <div v-if="open" class="pm-modal-backdrop" @click.self="emit('close')">
    <div class="pm-modal modal-panel">
      <header class="modal-header">
        <div>
          <h2>Assign Assessment</h2>
          <p v-if="assessmentTitle" class="pm-muted subtitle">{{ assessmentTitle }}</p>
        </div>
        <button type="button" class="pm-btn small" @click="emit('close')">Close</button>
      </header>

      <p v-if="errorMsg" class="pm-banner error">{{ errorMsg }}</p>
      <p v-if="loading" class="pm-muted">Loading sections and assignments…</p>

      <template v-else>
        <form class="assign-form" @submit.prevent="createAssignment">
          <div class="pm-field">
            <label for="assign-section">Section</label>
            <select
              id="assign-section"
              v-model="selectedSectionId"
              class="pm-input"
              required
            >
              <option value="" disabled>Select a section…</option>
              <option v-for="sec in sections" :key="sec.id" :value="sec.id">
                {{ sec.name || sec.section_id }} ({{ sec.enrollment_count }} students)
              </option>
            </select>
          </div>

          <div class="pm-field">
            <label for="assign-due">Due Date (optional)</label>
            <input
              id="assign-due"
              v-model="dueAt"
              type="datetime-local"
              class="pm-input"
            />
          </div>

          <label class="checkbox-row">
            <input v-model="isOpen" type="checkbox" />
            Open immediately
          </label>

          <button
            type="submit"
            class="pm-btn primary small"
            :disabled="saving || !selectedSectionId"
          >
            {{ saving ? 'Assigning…' : 'Assign to Section' }}
          </button>
        </form>

        <section class="current-section">
          <h3>Current Assignments ({{ assignments.length }})</h3>
          <p v-if="assignments.length === 0" class="pm-muted">Not assigned to any section yet.</p>
          <ul v-else class="assignment-list">
            <li v-for="a in assignments" :key="a.id" class="assignment-row">
              <div>
                <strong v-if="a.section_external_id">
                  <code>{{ a.section_external_id }}</code>
                </strong>
                <span v-else-if="a.assigned_player_ids.length">
                  {{ a.assigned_player_ids.length }} student(s):
                  {{ a.assigned_player_ids.map((id) => crosswalk.resolveName(id)).join(', ') }}
                </span>
                <span class="pm-muted meta">
                  · {{ a.is_open ? 'Open' : 'Closed' }}
                  <template v-if="a.due_at">
                    · Due {{ new Date(a.due_at).toLocaleString() }}
                  </template>
                </span>
              </div>
              <button
                type="button"
                class="pm-btn small"
                @click="removeAssignment(a.id)"
              >
                Remove
              </button>
            </li>
          </ul>
        </section>
      </template>
    </div>
  </div>
</template>

<style scoped>
.modal-panel {
  width: min(36rem, 100%);
  max-height: 85vh;
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;
}

.modal-header h2,
.current-section h3 {
  margin: 0;
}

.subtitle {
  margin: 0.25rem 0 0;
  font-size: 0.9rem;
}

.assign-form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.checkbox-row {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.9rem;
}

.assignment-list {
  list-style: none;
  margin: 0.5rem 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.assignment-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  padding: 0.45rem 0.6rem;
  border: 1px solid var(--pm-border-subtle);
  border-radius: var(--pm-radius);
  font-size: 0.9rem;
}

.meta {
  font-size: 0.85rem;
}
</style>
