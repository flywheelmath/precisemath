<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  listMyAssignments,
  type StudentAssignmentDTO,
} from '@/services/sectionsApi';

const router = useRouter();
const assignments = ref<StudentAssignmentDTO[]>([]);
const showSubmitted = ref(false);
const loading = ref(false);
const error = ref('');

const visibleAssignments = computed(() => 
  showSubmitted.value
    ? assignments.value
    : assignments.value.filter((a) => !a.is_submitted),
);

function getTitle(title: StudentAssignmentDTO['assessment_title']): string {
  if (typeof title === 'string') return title;
  return title?.en ?? title?.es ?? 'Untitled Assessment';
}

function formatDate(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
}

function isNotOpenYet(a: StudentAssignmentDTO): boolean {
  if (!a.opens_at) return false;
  return new Date(a.opens_at).getTime() > Date.now();
}

function isPastDue(a: StudentAssignmentDTO): boolean {
  if (!a.due_at) return false;
  return new Date(a.due_at).getTime() < Date.now();
}

async function fetchAssignments(): Promise<void> {
  loading.value = true;
  error.value = '';
  try {
    assignments.value = await listMyAssignments();
  } catch (err: any) {
    console.error('fetchAssignments failed:', err);
    error.value =
      err?.response?.data?.detail ?? err?.message ?? 'Failed to load assignments.';
  } finally {
    loading.value = false;
  }
}

function startAssessment(assessmentId: string): void {
  router.push({ name: 'assessment-session', params: { assessmentId } });
}

onMounted(fetchAssignments);
</script>

<template>
  <main class="pm-shell">
    <header class="pm-row-between">
      <h1>My Assignments</h1>
      <label class="toggle-row">
        <input v-model="showSubmitted" type="checkbox" />
        <span>Show submitted assignments</span>
      </label>
    </header>

    <p v-if="error" class="pm-msg error">{{ error }}</p>
    <div v-if="loading" class="pm-banner">Loading assignments…</div>

    <p v-else-if="visibleAssignments.length === 0" class="pm-muted">
      {{
        !showSubmitted && assignments.length > 0
          ? 'All open assignments have been submitted.'
          : 'You have no open assignments right now.'
      }}
    </p>

    <ul v-else class="assignment-list">
      <li
        v-for="a in visibleAssignments"
        :key="a.id"
        class="pm-panel pm-row-between"
        :class="{ 'is-submitted': a.is_submitted }"
      >
        <div>
          <strong>{{ getTitle(a.assessment_title) }}</strong>
          <div class="pm-muted">
            <span v-if="a.section_name">{{ a.section_name }} · </span>
            <span v-if="a.due_at">
              Due {{ formatDate(a.due_at) }}
              <span v-if="isPastDue(a)" class="tag-past"> (Past due)</span>
            </span>
            <span v-else>No due date</span>
          </div>
          <div v-if="!a.is_submitted && isNotOpenYet(a)" class="pm-muted">
            Opens {{ formatDate(a.opens_at) }}
          </div>
        </div>

        <button
          type="button"
          class="pm-btn"
          :class="{ primary: !a.is_submitted }"
          :disabled="a.is_submitted || isNotOpenYet(a)"
          @click="startAssessment(a.assessment_id)"
        >
          {{
            a.is_submitted
              ? 'Completed'
              : isNotOpenYet(a)
                ? 'Not Open Yet'
                : 'Start'
          }}
        </button>
      </li>
    </ul>
  </main>
</template>

<style scoped>
.assignment-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.toggle-row {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.9rem;
  cursor: pointer;
}

.is-submitted {
  opacity: 0.72;
}

.tag-submitted {
  margin-left: 0.5rem;
  padding: 0.1rem 0.45rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  background: #dcfce7;
  color: #166534;
}

.tag-past {
  color: #b91c1c;
  font-weight: 600;
}
</style>
