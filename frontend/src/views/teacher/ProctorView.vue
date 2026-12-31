<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import {
  listAssessmentAttempts,
  unlockAttempt,
  type ProctorAttemptDTO,
} from '@/services/engineApi'
import { resolveStudentName } from '@/utils/rosterCrosswalk'
import TeacherAssessmentNav from '@/components/teacher/TeacherAssessmentNav.vue';

const route = useRoute()
const assessmentId = String(route.params.assessmentId)

const attempts = ref<ProctorAttemptDTO[]>([])
const isLoading = ref(true)
const errorMessage = ref<string | null>(null)
const unlockingId = ref<string | null>(null)
let pollTimer: number | null = null

function loadLocalCrosswalk(): Record<string, string> {
  try {
    const raw = localStorage.getItem('precisemath_roster_crosswalk')
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function displayName(row: ProctorAttemptDTO): string {
  const crosswalk = loadLocalCrosswalk()
  return crosswalk[row.player_id] || row.pseudonym || row.player_id.slice(0, 8)
}

async function refresh(): Promise<void> {
  try {
    attempts.value = await listAssessmentAttempts(assessmentId)
    errorMessage.value = null
  } catch (err: any) {
    errorMessage.value = err?.response?.data?.detail ?? 'Could not load attempts.'
  } finally {
    isLoading.value = false
  }
}

async function handleUnlock(attemptId: string): Promise<void> {
  unlockingId.value = attemptId
  try {
    await unlockAttempt(attemptId)
    await refresh()
  } catch (err: any) {
    errorMessage.value = err?.response?.data?.detail ?? 'Could not unlock attempt.'
  } finally {
    unlockingId.value = null
  }
}

onMounted(() => {
  void refresh()
  pollTimer = window.setInterval(() => {
    void refresh()
  }, 20000)
})

onBeforeUnmount(() => {
  if (pollTimer !== null) {
    window.clearInterval(pollTimer)
  }
})
</script>

<template>
  <main class="pm-shell">
    <TeacherAssessmentNav :assessment-id="assessmentId"/>
    <header class="view-header">
      <h1>Proctor Strip</h1>
      <button type="button" class="pm-btn" @click="refresh">Refresh</button>
      <div class="header-actions">
        <RouterLink :to="{ name: 'assessments' }" class="pm-btn small">Assessments</RouterLink>
        <RouterLink :to="{ name: 'assessment-speed-grader', params: { assessmentId } }" class="pm-btn small">
          Speed Grader
        </RouterLink>
        <RouterLink :to="{ name: 'assessment-analytics', params: { assessmentId } }" class="pm-btn small">
          Analytics
        </RouterLink>
        <button type="button" class="pm-btn small" @click="refresh">Refresh</button>
      </div>
    </header>

    <div v-if="isLoading" class="pm-banner">Loading attempts...</div>
    <div v-else-if="errorMessage" class="pm-banner error">{{ errorMessage }}</div>
    <div v-else-if="attempts.length === 0" class="pm-banner">No attempts yet.</div>

    <table v-else class="pm-table">
      <thead>
        <tr>
          <th>Student</th>
          <th>Pseudonym</th>
          <th>Status</th>
          <th>Progress</th>
          <th>Lock Reason</th>
          <th>Action</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in attempts"
          :key="row.attempt_id"
          :class="{ locked: row.is_locked }"
        >
          <td>{{ resolveStudentName(row.player_id, row.pseudonym) }}</td>
          <td>{{ displayName(row) }}</td>
          <td>{{ row.status }}</td>
          <td>{{ row.answered_count }} / {{ row.total_items }}</td>
          <td>{{ row.lock_reason || '—' }}</td>
          <td class="actions-cell">
            <button
              v-if="row.is_locked"
              type="button"
              class="pm-btn primary"
              :disabled="unlockingId === row.attempt_id"
              @click="handleUnlock(row.attempt_id)"
            >
              {{ unlockingId === row.attempt_id ? 'Unlocking...' : 'Unlock' }}
            </button>
            <RouterLink
              :to="{
                name: 'student-grader',
                params: { assessmentId, attemptId: row.attempt_id },
              }"
              class="pm-btn"
            >
              Grade
            </RouterLink>
          </td>
        </tr>
      </tbody>
    </table>
  </main>
</template>

<style scoped>
.view-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.view-header h1 {
  margin: 0;
  font-size: 1.5rem;
}

tr.locked {
  background: rgba(255, 82, 82, 0.1);
}

.actions-cell {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

a.pm-btn {
  text-decoration: none;
  display: inline-block;
}
</style>
