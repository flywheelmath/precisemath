import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import type { SectionSyncEntry } from '@/services/sectionsApi';
import { hashIdentifier } from '@/utils/hashIdentifier';

const STORAGE_KEY = 'pm_roster_crosswalk_v1';

export interface CrosswalkRow {
  sid: string;
  player_id: string;
  section_id: string;
  teacher_id: string;
  display_name?: string;
}

export interface CrosswalkEntry {
  sid: string;
  first_name?: string;
  last_name?: string;
  display_name?: string;
  email?: string;
  identifier_hash?: string;
  section_ids: string[];
  teacher_ids: string[];
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseMasterCsv(csvText: string): CrosswalkRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];

  const headerLine = lines[0];
  if (!headerLine) return [];
  const headers = splitCsvLine(headerLine).map((h) => h.toLowerCase());

  const idxSid = headers.indexOf('sid');
  const idxPlayer = headers.indexOf('player_id');
  const idxSection = headers.indexOf('section_id');
  const idxTeacher = headers.indexOf('teacher');
  const idxName =
    headers.indexOf('name') !== -1
      ? headers.indexOf('name')
      : headers.indexOf('display_name');

  if (idxSid === -1 || idxPlayer === -1 || idxSection === -1 || idxTeacher === -1) {
    throw new Error(
      'CSV must include columns: sid, player_id, section_id, teacher',
    );
  }

  const rows: CrosswalkRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw) continue;
    const cols = splitCsvLine(raw);
    const sid = cols[idxSid] ?? '';
    const player_id = cols[idxPlayer] ?? '';
    const section_id = cols[idxSection] ?? '';
    const teacher_id = cols[idxTeacher] ?? '';
    if (!player_id || !section_id) continue;

    rows.push({
      sid,
      player_id,
      section_id,
      teacher_id,
      display_name: idxName !== -1 ? cols[idxName] || undefined : undefined,
    });
  }
  return rows;
}

function loadFromStorage(): Record<string, CrosswalkEntry> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, CrosswalkEntry>;
  } catch {
    return {};
  }
}

export const useCrosswalkStore = defineStore('crosswalk', () => {
  const byPlayerId = ref<Record<string, CrosswalkEntry>>(loadFromStorage());

  const loadedCount = computed(() => Object.keys(byPlayerId.value).length);

  function persist(): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(byPlayerId.value));
  }

  /**
   * Imports parsed master CSV rows:
   * 1. Updates localStorage crosswalk (keeps sid locally, never sent to server)
   * 2. Returns stripped SectionSyncEntry[] containing only UUIDs and section_id
   */
  function importMasterCsv(csvText: string): SectionSyncEntry[] {
    const rows = parseMasterCsv(csvText);

    const nextMap: Record<string, CrosswalkEntry> = {};
    const sections = new Map<
      string,
      { teacherIds: Set<string>; playerIds: Set<string> }
    >();

    for (const row of rows) {
      const existing = nextMap[row.player_id] ?? {
        sid: row.sid,
        display_name: row.display_name,
        section_ids: [],
        teacher_ids: [],
      };
      if (row.sid && !existing.sid) existing.sid = row.sid;
      if (row.display_name && !existing.display_name) {
        existing.display_name = row.display_name;
      }
      if (!existing.section_ids.includes(row.section_id)) {
        existing.section_ids.push(row.section_id);
      }
      if (row.teacher_id && !existing.teacher_ids.includes(row.teacher_id)) {
        existing.teacher_ids.push(row.teacher_id);
      }
      nextMap[row.player_id] = existing;

      let sec = sections.get(row.section_id);
      if (!sec) {
        sec = { teacherIds: new Set<string>(), playerIds: new Set<string>() };
        sections.set(row.section_id, sec);
      }
      sec.playerIds.add(row.player_id);
      if (row.teacher_id) sec.teacherIds.add(row.teacher_id);
    }

    byPlayerId.value = nextMap;
    persist();

    return Array.from(sections.entries()).map(([section_id, sets]) => ({
      section_id,
      teacher_ids: Array.from(sets.teacherIds),
      player_ids: Array.from(sets.playerIds),
    }));
  }

  function clearCrosswalk(): void {
    byPlayerId.value = {};
    localStorage.removeItem(STORAGE_KEY);
  }

  function resolveName(playerId: string, fallbackPseudonym?: string): string {
    const entry = byPlayerId.value[playerId];
    if (entry?.display_name) return entry.display_name;
    if (entry?.sid) return entry.sid;
    return fallbackPseudonym || playerId.slice(0, 8);
  }

  function resolveSid(playerId: string): string | null {
    return byPlayerId.value[playerId]?.sid ?? null;
  }


  function upsertSectionRows(
    sectionId: string,
    teacherId: string,
    rows: Array<{
      player_id: string;
      identifier_hash?: string;
      email?: string;
      sid?: string;
      first_name?: string;
      last_name?: string;
      display_name?: string;
    }>,
  ): void {
    const nextMap: Record<string, CrosswalkEntry> = { ...byPlayerId.value };

    for (const row of rows) {
      const existing: CrosswalkEntry = nextMap[row.player_id] ?? {
        sid: row.sid ?? '',
        first_name: row.first_name,
        last_name: row.last_name,
        display_name: row.display_name,
        email: row.email,
        identifier_hash: row.identifier_hash,
        section_ids: [],
        teacher_ids: [],
      };
      if (row.sid) existing.sid = row.sid;
      if (row.first_name !== undefined) existing.first_name = row.first_name;
      if (row.last_name !== undefined) existing.last_name = row.last_name;
      if (row.display_name) existing.display_name = row.display_name;
      if (row.email) existing.email = row.email;
      if (row.identifier_hash) existing.identifier_hash = row.identifier_hash;
      if (!existing.section_ids.includes(sectionId)) {
        existing.section_ids.push(sectionId);
      }
      if (teacherId && !existing.teacher_ids.includes(teacherId)) {
        existing.teacher_ids.push(teacherId);
      }
      nextMap[row.player_id] = existing;
    }

    byPlayerId.value = nextMap;
    persist();
  }

  function removeSection(sectionId: string): void {
    const nextMap: Record<string, CrosswalkEntry> = {};
    for (const [playerId, entry] of Object.entries(byPlayerId.value)) {
      const remaining = entry.section_ids.filter((id) => id !== sectionId);
      if (remaining.length > 0) {
        nextMap[playerId] = { ...entry, section_ids: remaining };
      }
    }
    byPlayerId.value = nextMap;
    persist();
  }

  function getRowsForSection(sectionId: string): Array<CrosswalkEntry & { player_id: string }> {
    return Object.entries(byPlayerId.value)
      .filter(([, entry]) => entry.section_ids.includes(sectionId))
      .map(([player_id, entry]) => ({ player_id, ...entry }));
  }

  function downloadSectionCsv(
    sectionId: string,
    metadata: { name: string; term?: string; period?: string },
  ): void {
    const esc = (v: string | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = [
      'section_id',
      'section_name',
      'term',
      'period',
      'player_id',
      'identifier_hash',
      'sid',
      'email',
      'display_name',
      'first_name',
      'last_name'
    ].join(',');

    const body = getRowsForSection(sectionId).map((r) =>
      [
        esc(sectionId),
        esc(metadata.name),
        esc(metadata.term),
        esc(metadata.period),
        esc(r.player_id),
        esc(r.identifier_hash),
        esc(r.sid),
        esc(r.email),
        esc(r.display_name),
        esc(r.first_name),
        esc(r.last_name),
      ].join(','),
    );

    const blob = new Blob([[header, ...body].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug = metadata.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    a.href = url;
    a.download = `section-${slug || sectionId}-crosswalk.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  interface HashedStudentRow {
    identifier_hash: string;
    email: string;
    display_name: string;
  }
  
  async function parseAndHashCsv(
    csvText: string,
    saltValue: string,
  ): Promise<HashedStudentRow[]> {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
  
    const out: HashedStudentRow[] = [];
    for (const line of lines) {
      const [rawEmail, ...rest] = line.split(',');
      const email = (rawEmail ?? '').trim();
      const display_name = rest.join(',').trim();
  
      if (!email || email.toLowerCase() === 'email') continue;
      const identifier_hash = await hashIdentifier(email, saltValue);
      out.push({ identifier_hash, email, display_name });
    }
    return out;
  }

  return {
    byPlayerId,
    loadedCount,
    importMasterCsv,
    upsertSectionRows,
    removeSection,
    getRowsForSection,
    downloadSectionCsv,
    clearCrosswalk,
    resolveName,
    resolveSid,
    parseAndHashCsv,
  };
});
