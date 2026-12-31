<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { getAnonymizationSalt } from '@/services/accountsApi';
import { sectionsApi } from '@/services/sectionsApi';
import { useCrosswalkStore } from '@/stores/crosswalk';
import { hashIdentifier } from '@/utils/hashIdentifier';

interface SavedSectionSummary {
  section_id: string;
  name: string;
  term: string;
  period: string;
  count: number;
}

interface EditableStudentRow {
  email: string;
  first_name: string;
  last_name: string;
}

const crosswalkStore = useCrosswalkStore();
const route = useRoute();
const router = useRouter();

const sectionId = computed(() =>
  route.params.sectionId ? String(route.params.sectionId) : null,
);
const isEditing = computed(() => Boolean(sectionId.value));

const form = reactive({
  name: '',
  term: '',
  period: '',
});

const students = ref<EditableStudentRow[]>([]);
const emailInputs = ref<Array<HTMLInputElement | null>>([]);
const showConfirmModal = ref(false);

const selectedFileName = ref('');
const salt = ref('');
const loading = ref(false);
const saving = ref(false);
const error = ref('');
const savedSection = ref<SavedSectionSummary | null>(null);

const missingLocalCrosswalk = ref(false);
const backendStudentCount = ref(0);

const activeStudentCount = computed(
  () => students.value.filter((s) => s.email.trim()).length,
);

function setEmailInputRef(el: unknown, index: number): void {
  emailInputs.value[index] = el instanceof HTMLInputElement ? el : null;
}

async function addStudentRow(): Promise<void> {
  students.value.push({ email: '', first_name: '', last_name: '' });
  const newIndex = students.value.length - 1;
  await nextTick();
  emailInputs.value[newIndex]?.focus();
}

function removeStudentRow(index: number): void {
  students.value.splice(index, 1);
  emailInputs.value.splice(index, 1);
}

function openConfirmModal(): void {
  error.value = '';
  if (!form.name.trim()) {
    error.value = 'Section name is required.';
    return;
  }
  if (!salt.value) {
    error.value = 'Anonymization salt could not be loaded (admin required).';
    return;
  }
  showConfirmModal.value = true;
}

function parseDelimitedRows(text: string): EditableStudentRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed: EditableStudentRow[] = [];
  for (const line of lines) {
    const delimiter = line.includes('\t') ? '\t' : ',';
    const cols = line.split(delimiter).map((s) => s.trim().replace(/^"|"$/g, ''));
    const [rawEmail = '', rawFirst = '', rawLast = ''] = cols;

    if (!rawEmail || rawEmail.toLowerCase() === 'email') continue;
    parsed.push({
      email: rawEmail,
      first_name: rawFirst,
      last_name: rawLast,
    });
  }
  return parsed;
}

function handleTablePaste(event: ClipboardEvent, rowIndex: number): void {
  const text = event.clipboardData?.getData('text/plain') ?? '';
  if (!text.includes('\n') && !text.includes('\t') && !text.includes(',')) {
    return;
  }

  const parsed = parseDelimitedRows(text);
  if (parsed.length === 0) return;

  event.preventDefault();

  const current = students.value[rowIndex];
  const isCurrentEmpty =
    !current?.email.trim() && !current?.first_name.trim() && !current?.last_name.trim();

  if (isCurrentEmpty) {
    students.value.splice(rowIndex, 1, ...parsed);
  } else {
    students.value.splice(rowIndex + 1, 0, ...parsed);
  }
}

async function handleFileUpload(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  selectedFileName.value = file.name;
  const incoming = parseDelimitedRows(await file.text());
  const existingEmails = new Set(
    students.value.map((s) => s.email.trim().toLowerCase()),
  );
  students.value.push(
    ...incoming.filter((r) => !existingEmails.has(r.email.trim().toLowerCase())),
  );
}

async function executeSave(): Promise<void> {
  showConfirmModal.value = false;
  error.value = '';

  if (missingLocalCrosswalk.value && activeStudentCount.value === 0) {
    error.value =
      'This section has existing enrollments on the server, but no local crosswalk was found in this browser. Upload or paste the roster CSV before saving so you do not deactivate existing students.';
    return;
  }

  if (!form.name.trim()) {
    error.value = 'Section name is required.';
    return;
  }
  if (!salt.value) {
    error.value = 'Anonymization salt could not be loaded (admin required).';
    return;
  }

  saving.value = true;
  try {
    const activeStudents = students.value.filter((s) => s.email.trim());
    const rows = await Promise.all(
      activeStudents.map(async (s) => {
        const email = s.email.trim();
        const first_name = s.first_name.trim();
        const last_name = s.last_name.trim();
        const display_name = [first_name, last_name].filter(Boolean).join(' ');
        return {
          identifier_hash: await hashIdentifier(email, salt.value),
          email,
          first_name,
          last_name,
          display_name,
        };
      }),
    );

    const backendPayload = {
      name: form.name.trim(),
      term: form.term.trim(),
      period: form.period.trim(),
      identifier_hashes: rows.map((r) => r.identifier_hash),
    };

    const result =
      isEditing.value && sectionId.value
        ? await sectionsApi.update(sectionId.value, backendPayload)
        : await sectionsApi.create(backendPayload);

    const resolvedId = String(result.id ?? sectionId.value);
    const teacherId = result.teacher_ids?.[0] ?? '';

    const playerIdByHash = new Map<string, string>();
    for (const s of result.students ?? []) {
      if (s.identifier_hash) {
        playerIdByHash.set(s.identifier_hash, s.player_id);
      }
    }

    const hashedRows = rows.map((r) => ({
      player_id: playerIdByHash.get(r.identifier_hash) ?? r.identifier_hash,
      identifier_hash: r.identifier_hash,
      email: r.email,
      first_name: r.first_name,
      last_name: r.last_name,
      display_name: r.display_name,
    }));

    crosswalkStore.upsertSectionRows(resolvedId, teacherId, hashedRows);

    savedSection.value = {
      section_id: resolvedId,
      name: form.name.trim(),
      term: form.term.trim(),
      period: form.period.trim(),
      count: rows.length,
    };
  } catch (err: any) {
    console.error('executeSave failed:', err);
    error.value =
      err?.response?.data?.detail ??
      err?.message ??
      'Failed to save section.';
  } finally {
    saving.value = false;
  }
}

onMounted(async () => {
  loading.value = true;
  try {
    salt.value = await getAnonymizationSalt();

    if (isEditing.value && sectionId.value) {
      const existing = await sectionsApi.get(sectionId.value);
      form.name = existing.name ?? '';
      form.term = (existing as any).term ?? '';
      form.period = (existing as any).period ?? '';

      const localRows = crosswalkStore.getRowsForSection(sectionId.value);
      students.value = localRows.map((r) => {
        if (r.first_name !== undefined || r.last_name !== undefined) {
          return {
            email: r.email ?? '',
            first_name: r.first_name ?? '',
            last_name: r.last_name ?? '',
          };
        }
        const parts = (r.display_name ?? '').trim().split(/\s+/);
        return {
          email: r.email ?? '',
          first_name: parts[0] ?? '',
          last_name: parts.slice(1).join(' '),
        };

        backendStudentCount.value = existing.students?.length ?? 0;
        const localRows = sectionId.value !== null
          ? crosswalkStore.getRowsForSection(sectionId.value as string)
          : [];
        missingLocalCrosswalk.value =
          backendStudentCount.value > 0 && localRows.length === 0;
      });
    }
  } catch (err: any) {
    error.value =
      err?.response?.data?.detail ?? 'Could not initialize section form.';
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <main class="pm-shell">
    <header class="pm-row-between">
      <h1>{{ isEditing ? 'Edit Section' : 'New Section' }}</h1>
      <button type="button" class="pm-btn" @click="router.push({ name: 'sections' })">
        Back to Sections
      </button>
    </header>

    <div v-if="loading" class="pm-banner">Loading…</div>

    <section v-else-if="savedSection" class="pm-panel">
      <h2>Section Saved</h2>
      <p>
        <strong>{{ savedSection.name }}</strong>
        ({{ savedSection.count }} students) has been saved to the server with
        <strong>pseudonymous IDs only</strong>. The pseudonym lookup table (metadata, hashed, and unhashed
        data) has been stored in this browser's <code>localStorage</code>.
      </p>
      <p class="pm-muted">
        Download and save the roster CSV to a secure location so you can
        restore student names if you switch browsers or clear your local storage.
      </p>
      <div class="pm-row">
        <button
          type="button"
          class="pm-btn primary"
          @click="
            crosswalkStore.downloadSectionCsv(savedSection.section_id, {
              name: savedSection.name,
              term: savedSection.term,
              period: savedSection.period,
            })
          "
        >
          Download roster CSV
        </button>
        <button type="button" class="pm-btn" @click="router.push({ name: 'sections' })">
          Done
        </button>
      </div>
    </section>

    <form v-else class="pm-panel" @submit.prevent="openConfirmModal">
      <label class="pm-field">
        <span>Section Name</span>
        <input
          v-model="form.name"
          class="pm-input"
          type="text"
          placeholder="Algebra 1 — Period 2"
          required
        />
      </label>

      <div class="pm-row">
        <label class="pm-field">
          <span>Term</span>
          <input v-model="form.term" class="pm-input" type="text" placeholder="2026-2027" />
        </label>
        <label class="pm-field">
          <span>Period</span>
          <input v-model="form.period" class="pm-input" type="text" placeholder="2" />
        </label>
      </div>

      <div class="pm-field">
        <span>Upload Student CSV (<code>email,first_name,last_name</code>)</span>
        <div class="pm-row file-picker">
          <label class="pm-btn small file-btn">
            Choose File
            <input
              type="file"
              accept=".csv,text/csv"
              class="sr-only"
              @change="handleFileUpload"
            />
          </label>
          <span class="pm-muted">
            {{ selectedFileName || 'No file chosen' }}
          </span>
        </div>
      </div>

      <div class="pm-field">
        <div class="pm-row-between">
          <span>Students ({{ students.length }})</span>
          <button type="button" class="pm-btn small" @click="addStudentRow">
            + Add Student
          </button>
        </div>

        <p v-if="missingLocalCrosswalk" class="pm-msg error">
          This section has <strong>{{ backendStudentCount }}</strong> enrolled
          student{{ backendStudentCount === 1 ? '' : 's' }} on the server, but no
          roster data was found in this browser's <code>localStorage</code>.
          Saving an empty table is blocked to prevent deactivating them—upload or
          paste your backup CSV to restore the roster.
        </p>

        <table v-if="students.length" class="roster-table">
          <thead>
            <tr>
              <th>Email</th>
              <th>First Name</th>
              <th>Last Name</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(student, idx) in students" :key="idx">
              <td>
                <input
                  :ref="(el) => setEmailInputRef(el, idx)"
                  v-model="student.email"
                  class="pm-input"
                  type="email"
                  placeholder="student@school.edu"
                  required
                  @paste="handleTablePaste($event, idx)"
                  @keydown.enter.prevent="addStudentRow"
                />
              </td>
              <td>
                <input
                  v-model="student.first_name"
                  class="pm-input"
                  type="text"
                  placeholder="Alice"
                  @keydown.enter.prevent="addStudentRow"
                />
              </td>
              <td>
                <input
                  v-model="student.last_name"
                  class="pm-input"
                  type="text"
                  placeholder="Smith"
                  @keydown.enter.prevent="addStudentRow"
                />
              </td>
              <td>
                <button
                  type="button"
                  class="pm-btn small danger"
                  @click="removeStudentRow(idx)"
                >
                  Remove
                </button>
              </td>
            </tr>
          </tbody>
        </table>
        <p v-else class="pm-muted">
          Upload a CSV (<code>email,first_name,last_name</code>) or click <strong>+ Add Student</strong>.
        </p>
      </div>

      <p v-if="error" class="pm-msg error">{{ error }}</p>

      <div class="pm-row">
        <button type="submit" class="pm-btn primary" :disabled="saving || !salt">
          {{
            saving
              ? 'Hashing & Saving…'
              : isEditing
                ? 'Save Changes'
                : 'Create Section & Hash Roster'
          }}
        </button>
      </div>
    </form>

    <div v-if="showConfirmModal" class="modal-backdrop">
      <div class="pm-panel modal-card">
        <h2>{{ isEditing ? 'Confirm Roster Update' : 'Confirm Zero-Knowledge Roster Save' }}</h2>
        <p>
          You are about to save <strong>{{ form.name }}</strong>
          ({{ activeStudentCount }} student{{ activeStudentCount === 1 ? '' : 's' }}).
        </p>
        <ul class="zk-summary">
          <li><strong>Sent to server:</strong> Section metadata and one-way SHA-256 hashes of student emails only.</li>
          <li><strong>Kept in this browser:</strong> Names, emails, and the hash lookup table (stored in <code>localStorage</code>).</li>
          <li><strong>Never sent:</strong> Student names or plaintext email addresses.</li>
        </ul>
        <div class="pm-row">
          <button
            type="button"
            class="pm-btn"
            :disabled="saving"
            @click="showConfirmModal = false"
          >
            Cancel
          </button>
          <button
            type="button"
            class="pm-btn primary"
            :disabled="saving"
            @click="executeSave"
          >
            {{ saving ? 'Hashing & Saving…' : 'Confirm & Hash Roster' }}
          </button>
        </div>
      </div>
    </div>
  </main>
</template>

<style scoped>
.file-picker {
  align-items: center;
  gap: 0.75rem;
}

.file-btn {
  cursor: pointer;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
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
}

.zk-summary {
  margin: 0.75rem 0 1.25rem;
  padding-left: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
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
