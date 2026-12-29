const CROSSWALK_STORAGE_KEY = 'precisemath_roster_crosswalk'

export function loadLocalCrosswalk(): Record<string, string> {
  try {
    const raw = localStorage.getItem(CROSSWALK_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Record<string, string>) : {}
  } catch {
    return {}
  }
}

export function resolveStudentName(
  playerId: string,
  pseudonym?: string | null,
  crosswalk: Record<string, string> = loadLocalCrosswalk(),
): string {
  return crosswalk[playerId] || pseudonym || playerId.slice(0, 8)
}
