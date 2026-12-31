<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { sectionsApi, type SectionSummaryDTO } from '@/services/sectionsApi';
import { useCrosswalkStore } from '@/stores/crosswalk';

const crosswalkStore = useCrosswalkStore();
const router = useRouter();

const sections = ref<SectionSummaryDTO[]>([]);
const loading = ref(false);
const error = ref('');

// Delete confirmation modal state
const sectionToDelete = ref<SectionSummaryDTO | null>(null);
const deleteConfirmText = ref('');
const deleting = ref(false);

function hasLocalRoster(sectionId: string): boolean {
  return crosswalkStore.getRowsForSection(sectionId).length > 0;
}

function downloadRoster(section: SectionSummaryDTO): void {
  crosswalkStore.downloadSectionCsv(section.id, {
    name: section.name,
  });
}

async function fetchSections(): Promise<void> {
  loading.value = true;
  error.value = '';
  try {
    sections.value = await sectionsApi.list();
  } catch (err: any) {
    console.error('fetchSections failed:', err);
    error.value =
      err?.response?.data?.detail ?? err?.message ?? 'Failed to load sections.';
  } finally {
    loading.value = false;
  }
}

function openDeleteModal(section: SectionSummaryDTO): void {
  sectionToDelete.value = section;
  deleteConfirmText.value = '';
}

function closeDeleteModal(): void {
  sectionToDelete.value = null;
  deleteConfirmText.value = '';
}

async function confirmDelete(): Promise<void> {
  if (!sectionToDelete.value || deleteConfirmText.value !== 'DELETE SECTION') return;
  deleting.value = true;
  error.value = '';
  try {
    const id = sectionToDelete.value.id;
    await sectionsApi.remove(id);
    crosswalkStore.removeSection(id);
    sections.value = sections.value.filter((s) => s.id !== id);
    closeDeleteModal();
  } catch (err: any) {
    console.error('confirmDelete failed:', err);
    error.value =
      err?.response?.data?.detail ?? err?.message ?? 'Failed to delete section.';
  } finally {
    deleting.value = false;
  }
}

onMounted(fetchSections);
</script>

<template>
  <main class="pm-shell">
    <header class="pm-row-between">
      <h1>Sections</h1>
      <button
        type="button"
        class="pm-btn primary"
        @click="router.push({ name: 'section-create' })"
      >
        + New Section
      </button>
    </header>

    <p v-if="error" class="pm-msg error">{{ error }}</p>
    <div v-if="loading" class="pm-banner">Loading sections…</div>

    <p v-else-if="sections.length === 0" class="pm-muted">
      No sections yet. Click <strong>+ New Section</strong> to create one.
    </p>

    <ul v-else class="section-list">
      <li v-for="section in sections" :key="section.id" class="pm-panel pm-row-between">
        <div>
          <strong>{{ section.name }}</strong>
          <div class="pm-muted">
            <span v-if="section.enrollment_count != null">
              {{ section.enrollment_count }} students
            </span>
            <span v-if="section.assignment_count != null">
              · {{ section.assignment_count }} open assignments
            </span>
          </div>
        </div>

        <div class="pm-row">
          <button
            v-if="hasLocalRoster(section.id)"
            type="button"
            class="pm-btn small"
            @click="downloadRoster(section)"
          >
            Download roster CSV
          </button>
          <button
            type="button"
            class="pm-btn small"
            @click="router.push({ name: 'section-edit', params: { sectionId: section.id } })"
          >
            Edit
          </button>
          <button
            type="button"
            class="pm-btn small danger"
            @click="openDeleteModal(section)"
          >
            Delete
          </button>
        </div>
      </li>
    </ul>

    <div v-if="sectionToDelete" class="modal-backdrop">
      <div class="pm-panel modal-card">
        <h2>Delete Section?</h2>
        <p class="pm-msg error">
          This permanently deletes <strong>{{ sectionToDelete.name }}</strong>, its roster
          enrollments, and its local crosswalk from this browser. This cannot be undone.
        </p>

        <label class="pm-field">
          <span>Type <code>DELETE SECTION</code> to confirm</span>
          <input
            v-model="deleteConfirmText"
            class="pm-input"
            type="text"
            placeholder="DELETE SECTION"
            autocomplete="off"
          />
        </label>

        <div class="pm-row">
          <button type="button" class="pm-btn" :disabled="deleting" @click="closeDeleteModal">
            Cancel
          </button>
          <button
            type="button"
            class="pm-btn danger"
            :disabled="deleting || deleteConfirmText !== 'DELETE SECTION'"
            @click="confirmDelete"
          >
            {{ deleting ? 'Deleting…' : 'Permanently Delete Section' }}
          </button>
        </div>
      </div>
    </div>
  </main>
</template>

<style scoped>
.section-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.55);
  display: grid;
  place-items: center;
  padding: 1rem;
  z-index: 50;
}

.modal-card {
  width: min(100%, 30rem);
  background: #ffffff;
  color: #111827;
  border: 1px solid #d1d5db;
  border-radius: 0.75rem;
  padding: 1.5rem;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
}

.modal-card code {
  background: #f3f4f6;
  color: #111827;
  padding: 0.1rem 0.3rem;
  border-radius: 0.25rem;
}
</style>
