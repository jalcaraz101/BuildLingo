export function normalizeTypography(value: string): string {
  return value
    .replace(/[‘’ʼ]/gu, "'")
    .replace(/[‐‑‒–—]/gu, "-")
    .replace(/\s+/gu, " ");
}

/** Accent- and case-insensitive form. Must stay in step with backend apps/content/text.py. */
export function searchNorm(value: string): string {
  return normalizeTypography(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f\u064b-\u0652\u0670]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/ł/g, "l");
}

export function shuffle<T>(items: readonly T[]): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

export function formatDate(value: string | null, withTime = false): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    ...(withTime ? { timeStyle: "short" } : {}),
  }).format(new Date(value));
}

export const percent = (value: number | null) => (value === null ? "—" : `${value}%`);
