<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  getAssessmentAnalytics,
  listAssessments,
  type AnalyticsDTO,
  type AssessmentSummaryDTO,
} from '@/services/engineApi'
import { useCrosswalkStore } from '@/stores/crosswalk'
import { localizeContent } from '@/utils/localizeContent'
import type { SupportedLocale } from '@/i18n'
import TeacherAssessmentNav from '@/components/teacher/TeacherAssessmentNav.vue'

const route = useRoute()
const crosswalk = useCrosswalkStore()

const assessmentId = computed(() => String(route.params.assessmentId))
const { locale } = useI18n()
const currentLocale = computed<SupportedLocale>(() => (locale.value === 'es' ? 'es' : 'en'))

const analytics = ref<AnalyticsDTO | null>(null)
const assessmentMeta = ref<AssessmentSummaryDTO | null>(null)
const isLoading = ref(true)
const errorMessage = ref<string | null>(null)

const assessmentTitle = computed(() => {
  if (!assessmentMeta.value) return 'Analytics'
  return localizeContent(assessmentMeta.value.title, currentLocale.value)
})

const histogramBars = computed(() => {
  const buckets = analytics.value?.histogram ?? []
  const maxCount = Math.max(1, ...buckets.map((b) => b.count))
  return buckets.map((b) => ({
    ...b,
    heightPct: (b.count / maxCount) * 100,
  }))
})

const sortedItems = computed(() => {
  const items = [...(analytics.value?.items ?? [])]
  return items.sort((a, b) => {
    if (a.pct_correct === null && b.pct_correct === null) return a.order - b.order
    if (a.pct_correct === null) return 1
    if (b.pct_correct === null) return -1
    return a.pct_correct - b.pct_correct
  })
})

function fmtPct(v: number | null): string {
  return v === null ? '—' : `${v.toFixed(1)}%`
}

function fmtNum(v: number | null): string {
  return v === null ? '—' : Number(v.toFixed(2)).toString()
}

function csvEscape(value: string | number): string {
  const s = String(value)
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

function exportCsv(): void {
  const rowsData = analytics.value?.attempts ?? []
  if (rowsData.length === 0) return

  const headers = [
    'Student',
    'Player UUID',
    'Status',
    'Answered',
    'Total Items',
    'Score',
    'Max Points',
    'Percent',
  ]
  const rows = rowsData.map((a) => {
    const hasScore = a.total_score !== null && a.total_max > 0
    const pct = hasScore ? ((a.total_score! / a.total_max) * 100).toFixed(1) : ''
    return [
      crosswalk.resolveName(a.player_id, a.pseudonym ?? undefined),
      a.player_id,
      a.status,
      a.answered_count,
      a.total_items,
      hasScore ? a.total_score! : '',
      a.total_max,
      pct,
    ]
      .map(csvEscape)
      .join(',')
  })

  const csv = [headers.join(','), ...rows].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `precisemath-${assessmentId.value}-results.csv`
  link.click()
  URL.revokeObjectURL(url)
}

async function loadData(): Promise<void> {
  isLoading.value = true
  errorMessage.value = null
  try {
    const [data, allAssessments] = await Promise.all([
      getAssessmentAnalytics(assessmentId.value),
      listAssessments().catch(() => [] as AssessmentSummaryDTO[]),
    ])
    analytics.value = data
    assessmentMeta.value =
      allAssessments.find((a) => a.id === assessmentId.value) ?? null
  } catch (err: any) {
    errorMessage.value = err?.response?.data?.detail ?? 'Could not load analytics.'
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  void loadData()
})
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
        <button type="button" class="pm-btn small" @click="loadData">Refresh</button>
        <button
          type="button"
          class="pm-btn primary small"
          :disabled="!analytics || analytics.attempts.length === 0"
          @click="exportCsv"
        >
          Export CSV
        </button>
      </div>
    </header>

    <TeacherAssessmentNav :assessment-id="assessmentId" />

    <div v-if="isLoading" class="pm-banner">Loading analytics...</div>
    <div v-else-if="errorMessage" class="pm-banner error">{{ errorMessage }}</div>
    <div v-else-if="!analytics || analytics.attempts.length === 0" class="pm-banner">
      No attempts yet.
    </div>

    <template v-else>
      <section class="stats-grid">
        <article class="pm-card stat-card">
          <span class="stat-label">Scored Attempts</span>
          <strong class="stat-value">
            {{ analytics.summary.count }} / {{ analytics.attempts.length }}
          </strong>
        </article>
        <article class="pm-card stat-card">
          <span class="stat-label">Mean</span>
          <strong class="stat-value">{{ fmtPct(analytics.summary.mean) }}</strong>
        </article>
        <article class="pm-card stat-card">
          <span class="stat-label">Median</span>
          <strong class="stat-value">{{ fmtPct(analytics.summary.median) }}</strong>
        </article>
        <article class="pm-card stat-card">
          <span class="stat-label">Range</span>
          <strong class="stat-value">
            {{
              analytics.summary.min !== null
                ? `${fmtPct(analytics.summary.min)} – ${fmtPct(analytics.summary.max)}`
                : '—'
            }}
          </strong>
        </article>
      </section>

      <section v-if="analytics.summary.count > 0" class="pm-card">
        <h2 class="card-heading">Score Distribution</h2>
        <div class="histogram">
          <div v-for="bucket in histogramBars" :key="bucket.label" class="bar-col">
            <span class="bar-count">{{ bucket.count }}</span>
            <div class="bar-track">
              <div class="bar-fill" :style="{ height: `${bucket.heightPct}%` }" />
            </div>
            <span class="bar-label">{{ bucket.label }}</span>
          </div>
        </div>
      </section>

      <section v-if="sortedItems.length > 0" class="pm-card">
        <h2 class="card-heading">Item Breakdown (Lowest % First)</h2>
        <table class="pm-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Type</th>
              <th>Prompt</th>
              <th>Responses</th>
              <th>Avg Score</th>
              <th>% Correct</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in sortedItems" :key="item.assessment_item_id">
              <td>Q{{ item.order + 1 }}</td>
              <td><code>{{ item.interaction_type }}</code></td>
              <td class="prompt-cell">{{ localizeContent(item.prompt, currentLocale) }}</td>
              <td>{{ item.response_count }}</td>
              <td>{{ fmtNum(item.avg_score) }} / {{ item.max_points }}</td>
              <td>
                <span
                  class="pm-badge"
                  :class="{
                    low: item.pct_correct !== null && item.pct_correct < 60,
                    mid: item.pct_correct !== null && item.pct_correct >= 60 && item.pct_correct < 80,
                    high: item.pct_correct !== null && item.pct_correct >= 80,
                  }"
                >
                  {{ fmtPct(item.pct_correct) }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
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
  gap: 0.5rem;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
  gap: 0.85rem;
}

.stat-card {
  gap: 0.3rem;
}

.stat-label {
  font-size: 0.78rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  opacity: 0.7;
}

.stat-value {
  font-size: 1.35rem;
}

.card-heading {
  margin: 0 0 1rem;
  font-size: 1rem;
}

.histogram {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 0.75rem;
  align-items: end;
  height: 11rem;
}

.bar-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.35rem;
  height: 100%;
}

.bar-count {
  font-size: 0.8rem;
  opacity: 0.85;
}

.bar-track {
  flex: 1;
  width: 100%;
  max-width: 3.5rem;
  display: flex;
  align-items: flex-end;
  background: rgba(255, 255, 255, 0.06);
  border-radius: 4px;
  overflow: hidden;
}

.bar-fill {
  width: 100%;
  background: var(--pm-accent);
  border-radius: 4px 4px 0 0;
  transition: height 0.2s ease;
}

.bar-label {
  font-size: 0.75rem;
  opacity: 0.75;
}

.prompt-cell {
  max-width: 24rem;
}
</style>
