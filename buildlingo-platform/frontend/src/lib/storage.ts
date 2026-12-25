/** localStorage that tolerates private browsing, full disks, and corrupted values. */

export function readText(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeText(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage is unavailable; the value still applies for this visit.
  }
}

export function readJson<T>(key: string, isValid: (value: unknown) => value is T, fallback: T): T {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return isValid(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

export const isIdList = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every(Number.isInteger);

export const readIds = (key: string) => readJson(key, isIdList, []);
