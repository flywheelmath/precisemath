import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import type { SectionSyncEntry } from '@/services/sectionsApi';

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
  display_name?: string;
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

  return {
    byPlayerId,
    loadedCount,
    importMasterCsv,
    clearCrosswalk,
    resolveName,
    resolveSid,
  };
});
