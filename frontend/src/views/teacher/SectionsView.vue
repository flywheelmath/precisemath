<script setup lang="ts">
import { onMounted, ref } from 'vue';
import {
  sectionsApi,
  type SectionDetailDTO,
  type SectionSummaryDTO,
} from '@/services/sectionsApi';
import { useCrosswalkStore } from '@/stores/crosswalk';

const crosswalk = useCrosswalkStore();

const sections = ref<SectionSummaryDTO[]>([]);
const selectedSection = ref<SectionDetailDTO | null>(null);
const loading = ref(true);
const syncing = ref(false);
const errorMsg = ref('');
const statusMsg = ref('');
const missingIds = ref<string[]>([]);

async function loadSections(): Promise<void> {
  loading.value = true;
  errorMsg.value = '';
  try {
    sections.value = await sectionsApi.list();
  } catch (err: any) {
    errorMsg.value = err?.response?.data?.detail ?? 'Could not load sections.';
  } finally {
    loading.value = false;
  }
}

async function openSection(sectionId: string): Promise<void> {
  errorMsg.value = '';
  try {
    selectedSection.value = await sectionsApi.get(sectionId);
  } catch (err: any) {
    errorMsg.value = err?.response?.data?.detail ?? 'Could not load section roster.';
  }
}

async function onCsvSelected(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  errorMsg.value = '';
  statusMsg.value = '';
  missingIds.value = [];
  syncing.value = true;

  try {
    const text = await file.text();
    const payload = crosswalk.importMasterCsv(text);
    const res = await sectionsApi.sync(payload);
    statusMsg.value = `Synced ${res.synced.length} section(s). Crosswalk cached locally (${crosswalk.loadedCount} players).`;
    missingIds.value = res.missing_player_ids;
    await loadSections();
    if (selectedSection.value) {
      await openSection(selectedSection.value.id);
    }
  } catch (err: any) {
    errorMsg.value =
      err?.response?.data?.detail ??
      (err instanceof Error ? err.message : 'CSV sync failed.');
  } finally {
    syncing.value = false;
    input.value = '';
  }
}

onMounted(() => {
  void loadSections();
});
</script>

<template>
  <main class="pm-shell narrow">
    <header class="view-header">
      <div class="header-left">
        <RouterLink :to="{ name: 'assessments' }" class="pm-btn small">
          Assessments
        </RouterLink>
        <RouterLink :to="{ name: 'roster-hasher' }" class="pm-btn small">
          Roster Hasher
        </RouterLink>
        <h1>Sections</h1>
      </div>

      <div class="header-actions">
        <label class="pm-btn primary small file-btn">
          {{ syncing ? 'Syncing…' : 'Sync Master CSV' }}
          <input
            type="file"
            accept=".csv,text/csv"
            :disabled="syncing"
            @change="onCsvSelected"
          />
        </label>
        <button
          v-if="crosswalk.loadedCount > 0"
          type="button"
          class="pm-btn small"
          @click="crosswalk.clearCrosswalk()"
        >
          Clear Local CSV ({{ crosswalk.loadedCount }})
        </button>
      </div>
    </header>

    <p v-if="statusMsg" class="pm-banner">{{ statusMsg }}</p>
    <p v-if="errorMsg" class="pm-banner error">{{ errorMsg }}</p>

    <div v-if="missingIds.length > 0" class="pm-banner">
      <strong>{{ missingIds.length }} player ID(s) not yet in database:</strong>
      <code class="missing-list">{{ missingIds.join(', ') }}</code>
    </div>

    <div v-if="loading" class="pm-banner">Loading sections…</div>
    <div v-else-if="sections.length === 0" class="pm-banner">
      No sections yet. Upload a master CSV (<code>sid, player_id, section_id, teacher</code>) to populate rosters.
    </div>

    <div v-else class="sections-grid">
      <ul class="section-list">
        <li
          v-for="sec in sections"
          :key="sec.id"
          class="pm-card section-card"
          :class="{ active: selectedSection?.id === sec.id }"
          @click="openSection(sec.id)"
        >
          <div>
            <strong>{{ sec.name || sec.section_id }}</strong>
            <p class="pm-muted meta">
              <code>{{ sec.section_id }}</code>
              · {{ sec.enrollment_count }} students
              · {{ sec.assignment_count }} open
            </p>
          </div>
          <span class="pm-badge">{{ sec.teacher_ids.length }} teacher(s)</span>
        </li>
      </ul>

      <section v-if="selectedSection" class="pm-card roster-panel">
        <header class="roster-header">
          <div>
            <h2>{{ selectedSection.name || selectedSection.section_id }}</h2>
            <p class="pm-muted meta">
              <code>{{ selectedSection.section_id }}</code>
              · {{ selectedSection.students.length }} active students
            </p>
          </div>
        </header>

        <ul v-if="selectedSection.students.length > 0" class="roster-list">
          <li v-for="student in selectedSection.students" :key="student.player_id" class="roster-row">
            <span>{{ crosswalk.resolveName(student.player_id, student.pseudonym) }}</span>
            <code class="pm-muted">{{ student.pseudonym }}</code>
          </li>
        </ul>
        <p v-else class="pm-muted">No active students enrolled in this section.</p>
      </section>
    </div>
  </main>
</template>

<style scoped>
.view-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-bottom: 1.25rem;
}

.header-left,
.header-actions {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.view-header h1 {
  margin: 0;
  font-size: 1.5rem;
}

.file-btn input[type='file'] {
  display: none;
}

.missing-list {
  display: block;
  margin-top: 0.35rem;
  font-size: 0.8rem;
  word-break: break-all;
}

.sections-grid {
  display: grid;
  grid-template-columns: minmax(16rem, 1fr) minmax(18rem, 1.4fr);
  gap: 1rem;
  align-items: start;
}

@media (max-width: 720px) {
  .sections-grid {
    grid-template-columns: 1fr;
  }
}

.section-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.section-card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  cursor: pointer;
}

.section-card.active {
  border-color: var(--pm-accent);
  background: var(--pm-accent-soft);
}

.meta {
  margin: 0.25rem 0 0;
  font-size: 0.85rem;
}

.roster-header h2 {
  margin: 0;
  font-size: 1.15rem;
}

.roster-list {
  list-style: none;
  margin: 0.75rem 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.roster-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.4rem 0.5rem;
  border: 1px solid var(--pm-border-subtle);
  border-radius: var(--pm-radius);
  font-size: 0.9rem;
}
</style>
