<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  listAssessmentAttempts,
  listAssessments,
  unlockAttempt,
  type AssessmentSummaryDTO,
  type ProctorAttemptDTO,
} from '@/services/engineApi'
import { useCrosswalkStore } from '@/stores/crosswalk'
import { localizeContent } from '@/utils/localizeContent'
import type { SupportedLocale } from '@/i18n'
import TeacherAssessmentNav from '@/components/teacher/TeacherAssessmentNav.vue'

const route = useRoute()
const crosswalk = useCrosswalkStore()
const { locale } = useI18n()
const currentLocale = computed<SupportedLocale>(() => (locale.value === 'es' ? 'es' : 'en'))

const assessmentId = computed(() => String(route.params.assessmentId))

const attempts = ref<ProctorAttemptDTO[]>([])
const assessmentMeta = ref<AssessmentSummaryDTO | null>(null)
const isLoading = ref(true)
const errorMessage = ref<string | null>(null)
const unlockingId = ref<string | null>(null)

const showLockedOnly = ref(false)
const autoRefresh = ref(true)
const lastUpdated = ref<Date | null>(null)
let pollTimer: number | null = null

const assessmentTitle = computed(() => {
  if (!assessmentMeta.value) return 'Proctor Strip'
  return localizeContent(assessmentMeta.value.title, currentLocale.value)
})

const lockedCount = computed(() => attempts.value.filter((a) => a.is_locked).length)
const inProgressCount = computed(
  () => attempts.value.filter((a) => !a.is_locked && a.status === 'active').length,
)

const visibleAttempts = computed(() => {
  const filtered = showLockedOnly.value
    ? attempts.value.filter((a) => a.is_locked)
    : attempts.value

  return [...filtered].sort((a, b) => {
    if (a.is_locked !== b.is_locked) return a.is_locked ? -1 : 1
    const nameA = crosswalk.resolveName(a.player_id, a.pseudonym)
    const nameB = crosswalk.resolveName(b.player_id, b.pseudonym)
    return nameA.localeCompare(nameB)
  })
})

const formattedLastUpdated = computed(() => {
  if (!lastUpdated.value) return '—'
  return lastUpdated.value.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
})

function progressPct(row: ProctorAttemptDTO): number {
  if (!row.total_items) return 0
  return Math.min(100, Math.round((row.answered_count / row.total_items) * 100))
}

async function refresh(): Promise<void> {
  try {
    attempts.value = await listAssessmentAttempts(assessmentId.value)
    lastUpdated.value = new Date()
    errorMessage.value = null
  } catch (err: any) {
    errorMessage.value = err?.response?.data?.detail ?? 'Could not load attempts.'
  } finally {
    isLoading.value = false
  }
}

async function loadMeta(): Promise<void> {
  try {
    const all = await listAssessments()
    assessmentMeta.value = all.find((a) => a.id === assessmentId.value) ?? null
  } catch {
    // non-blocking metadata fetch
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

function startPolling(): void {
  stopPolling()
  if (!autoRefresh.value) return
  pollTimer = window.setInterval(() => {
    if (autoRefresh.value) void refresh()
  }, 20000)
}

function stopPolling(): void {
  if (pollTimer !== null) {
    window.clearInterval(pollTimer)
    pollTimer = null
  }
}

onMounted(() => {
  void loadMeta()
  void refresh()
  startPolling()
})

onBeforeUnmount(stopPolling)
</script>

<template>
  <main class="pm-shell">
    <header class="view-header">
      <div class="title-block">
        <h1>{{ assessmentTitle }}</h1>
        <p v-if="assessmentMeta" class="pm-muted meta-row">
          <span>{{ assessmentMeta.item_count }} items</span>
          <span v-if="assessmentMeta.time_limit_seconds">
            &middot; {{ Math.ceil(assessmentMeta.time_limit_seconds / 60) }} min
          </span>
          <span class="pm-badge">
            {{ assessmentMeta.is_public ? 'Public' : 'Private' }}
          </span>
          <span
            v-if="assessmentMeta.force_fullscreen || assessmentMeta.lock_on_exit"
            class="pm-badge mid"
          >
            Proctored
          </span>
        </p>
      </div>

      <div class="header-actions">
        <span class="pm-muted updated-label">Updated {{ formattedLastUpdated }}</span>
        <button type="button" class="pm-btn small" @click="refresh">Refresh</button>
      </div>
    </header>

    <TeacherAssessmentNav :assessment-id="assessmentId" />

    <section class="proctor-toolbar">
      <div class="status-pills">
        <span class="pm-badge" :class="{ low: lockedCount > 0 }">
          {{ lockedCount }} Locked
        </span>
        <span class="pm-badge mid">{{ inProgressCount }} In Progress</span>
        <span class="pm-badge">{{ attempts.length }} Total</span>
      </div>

      <div class="toggle-group">
        <label class="toggle-row">
          <input v-model="showLockedOnly" type="checkbox" />
          <span>Locked only</span>
        </label>
        <label class="toggle-row">
          <input v-model="autoRefresh" type="checkbox" @change="startPolling" />
          <span>Auto-refresh (20s)</span>
        </label>
      </div>
    </section>

    <div v-if="isLoading" class="pm-banner">Loading attempts...</div>
    <div v-else-if="errorMessage" class="pm-banner error">{{ errorMessage }}</div>
    <div v-else-if="attempts.length === 0" class="pm-banner">No attempts yet.</div>
    <div v-else-if="visibleAttempts.length === 0" class="pm-banner">
      No locked attempts right now.
    </div>

    <table v-else class="pm-table">
      <thead>
        <tr>
          <th>Student</th>
          <th>Status</th>
          <th>Progress</th>
          <th>Lock Reason</th>
          <th>Action</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in visibleAttempts"
          :key="row.attempt_id"
          :class="{ locked: row.is_locked }"
        >
          <td>{{ crosswalk.resolveName(row.player_id, row.pseudonym) }}</td>
          <td>
            <span class="pm-badge" :class="{ low: row.is_locked }">
              {{ row.is_locked ? 'locked' : row.status }}
            </span>
          </td>
          <td class="progress-cell">
            <span>{{ row.answered_count }} / {{ row.total_items }}</span>
            <div class="progress-track">
              <div class="progress-fill" :style="{ width: `${progressPct(row)}%` }" />
            </div>
          </td>
          <td>{{ row.lock_reason || '—' }}</td>
          <td class="actions-cell">
            <button
              v-if="row.is_locked"
              type="button"
              class="pm-btn primary small"
              :disabled="unlockingId === row.attempt_id"
              @click="handleUnlock(row.attempt_id)"
            >
              {{ unlockingId === row.attempt_id ? 'Unlocking...' : 'Unlock' }}
            </button>
            <RouterLink
              :to="{
                name: 'assessment-attempt-grader',
                params: { assessmentId, attemptId: row.attempt_id },
              }"
              class="pm-btn small"
            >
              Grade attempt
            </RouterLink>
          </td>
        </tr>
      </tbody>
    </table>
  </main>
</template>

<style scoped>
.breadcrumb-row {
  margin-bottom: 0.4rem;
}

.back-link {
  font-size: 0.85rem;
  text-decoration: none;
  color: inherit;
  opacity: 0.75;
}

.back-link:hover {
  opacity: 1;
  text-decoration: underline;
}

.view-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-bottom: 0.75rem;
}

.title-block h1 {
  margin: 0 0 0.25rem;
  font-size: 1.5rem;
}

.meta-row {
  margin: 0;
  font-size: 0.85rem;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}

.updated-label {
  font-size: 0.82rem;
}

.proctor-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin: 0.75rem 0 1rem;
}

.status-pills,
.toggle-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.6rem;
}

.toggle-row {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.88rem;
  cursor: pointer;
}

tr.locked {
  background: rgba(255, 82, 82, 0.1);
}

.progress-cell {
  min-width: 9rem;
}

.progress-track {
  margin-top: 0.25rem;
  height: 0.35rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--pm-accent);
  transition: width 0.2s ease;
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
