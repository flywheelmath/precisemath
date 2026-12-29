<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import {
  listAssessmentAttempts,
  unlockAttempt,
  type ProctorAttemptDTO,
} from '@/services/engineApi'
import { resolveStudentName } from '@/utils/rosterCrosswalk'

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
  <main class="proctor-shell">
    <header class="proctor-header">
      <h1>Proctor Strip</h1>
      <button type="button" class="action-btn" @click="refresh">Refresh</button>
    </header>

    <div v-if="isLoading" class="state-banner">Loading attempts...</div>
    <div v-else-if="errorMessage" class="state-banner error">{{ errorMessage }}</div>
    <div v-else-if="attempts.length === 0" class="state-banner">No attempts yet.</div>

    <table v-else class="proctor-table">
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
              class="action-btn primary"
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
              class="action-btn"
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
.proctor-shell {
  max-width: 60rem;
  margin: 0 auto;
  padding: 1.5rem 1rem 3rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.proctor-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.proctor-header h1 {
  margin: 0;
  font-size: 1.5rem;
}

.proctor-table {
  width: 100%;
  border-collapse: collapse;
}

.proctor-table th,
.proctor-table td {
  text-align: left;
  padding: 0.7rem 0.6rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);
}

.proctor-table tr.locked {
  background: rgba(255, 82, 82, 0.1);
}

.action-btn {
  padding: 0.4rem 0.85rem;
  border: 1px solid rgba(0, 229, 255, 0.4);
  border-radius: 6px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.action-btn.primary {
  background: #00e5ff;
  color: #0a0f14;
  border-color: #00e5ff;
  font-weight: 600;
}

.action-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.state-banner {
  padding: 1rem;
  border-radius: 6px;
  border: 1px solid rgba(0, 229, 255, 0.3);
}

.state-banner.error {
  border-color: #ff5252;
  color: #ff8a80;
}

.actions-cell {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.action-btn {
  /* existing rules... */
  text-decoration: none;
  display: inline-block;
}
</style>
