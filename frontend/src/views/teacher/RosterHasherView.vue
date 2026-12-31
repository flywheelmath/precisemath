<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { getAnonymizationSalt } from '@/services/accountsApi';
import { hashIdentifier } from '@/utils/hashIdentifier';

export interface HashedRosterRow {
  identifier_hash: string;
  label: string;
}

const emit = defineEmits<{
  ingested: [rows: HashedRosterRow[]];
}>();

const salt = ref('');
const saltError = ref('');

const rawInput = ref('');
const processedRows = ref<HashedRosterRow[]>([]);
const errorMessage = ref('');
const isProcessing = ref(false);

async function processRoster(): Promise<void> {
  errorMessage.value = '';
  processedRows.value = [];

  if (!salt.value.trim()) {
    errorMessage.value = 'Salt is required so hashes match the backend.';
    return;
  }

  const lines = rawInput.value
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    errorMessage.value = 'Paste at least one "email,name" row.';
    return;
  }

  isProcessing.value = true;
  try {
    const out: HashedRosterRow[] = [];
    for (const line of lines) {
      const [rawEmail, ...rest] = line.split(',');
      const email = (rawEmail ?? '').trim();
      const label = rest.join(',').trim();

      if (!email || email.toLowerCase() === 'email') continue; // skip header

      const identifier_hash = await hashIdentifier(email, salt.value);
      out.push({ identifier_hash, label });
    }
    processedRows.value = out;
    emit('ingested', out);
  } finally {
    isProcessing.value = false;
  }
}

function downloadCsv(): void {
  const header = 'identifier_hash,name';
  const body = processedRows.value.map((r) => {
    const safeLabel = `"${r.label.replace(/"/g, '""')}"`;
    return `${r.identifier_hash},${safeLabel}`;
  });
  const blob = new Blob([[header, ...body].join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'roster_hashed.csv';
  a.click();
  URL.revokeObjectURL(url);
}

onMounted(async () => {
  try {
    salt.value = await getAnonymizationSalt();
  } catch (err: any) {
    saltError.value =
      err?.response?.data?.detail ?? 'Could not load anonymization salt (admin required).';
  }
});
</script>

<template>
  <section class="pm-panel">
    <h2 class="panel-heading">Hash &amp; Ingest Roster (Client-Side)</h2>
    <p class="pm-muted">
      Raw emails are hashed in your browser and never sent to the server.
    </p>

    <label class="pm-field">
      <span>Anonymization Salt</span>
      <p v-if="saltError" class="pm-msg error">{{ saltError }}</p>
    </label>

    <label class="pm-field">
      <span>Roster CSV (<code>email,name</code> per line)</span>
      <textarea
        v-model="rawInput"
        class="pm-input"
        rows="6"
        placeholder="alice@school.edu,Alice Smith&#10;bob@school.edu,Bob Jones"
      />
    </label>

    <div class="pm-row">
      <button
        type="button"
        class="pm-btn primary"
        :disabled="isProcessing || !salt"
        @click="processRoster"
      >
        {{ isProcessing ? 'Hashing…' : 'Hash & Ingest' }}
      </button>
      <button
        v-if="processedRows.length"
        type="button"
        class="pm-btn"
        @click="downloadCsv"
      >
        Download Hashed CSV ({{ processedRows.length }})
      </button>
    </div>

    <p v-if="errorMessage" class="pm-msg error">{{ errorMessage }}</p>
  </section>
</template>
