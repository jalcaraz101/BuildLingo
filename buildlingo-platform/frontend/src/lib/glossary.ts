import { normalizeTypography } from "./text";

/** One card's labels by language; the first label is the preferred translation. */
export type GlossaryEntry = Record<string, string[]>;

export function normalizePhrase(value: string): string {
  return normalizeTypography(value)
    .normalize("NFC")
    .toLowerCase()
    .trim()
    .replace(/^[¿¡]+|[.?!。？！؟۔।]+$/gu, "")
    .trim();
}

export class Glossary {
  /** phrase -> language -> entries */
  private readonly index = new Map<string, Map<string, Set<GlossaryEntry>>>();

  constructor(entries: GlossaryEntry[]) {
    for (const entry of entries) {
      for (const [language, labels] of Object.entries(entry)) {
        for (const label of labels) {
          const key = normalizePhrase(label);
          if (!key) continue;
          const languages = this.index.get(key) ?? new Map<string, Set<GlossaryEntry>>();
          const matches = languages.get(language) ?? new Set<GlossaryEntry>();
          matches.add(entry);
          languages.set(language, matches);
          this.index.set(key, languages);
        }
      }
    }
  }

  /** The translation, or "" unless every matching card agrees on it. */
  translate(text: string, from: string, to: string): string {
    const matches = this.index.get(normalizePhrase(text))?.get(from) ?? [];
    const answers = new Set([...matches].map((entry) => entry[to]?.[0]).filter(Boolean));
    return answers.size === 1 ? [...answers][0]! : "";
  }

  /** Trade terms inside a longer message, with BuildLingo's own translation of each. */
  termsIn(text: string, from: string, to: string, limit = 6): { term: string; translation: string }[] {
    const words = normalizePhrase(text).split(/[\s,.;:!?¿¡()"“”]+/u).filter(Boolean);
    const found = new Map<string, string>();
    for (let start = 0; start < words.length && found.size < limit; start++) {
      for (let length = Math.min(4, words.length - start); length > 0; length--) {
        const phrase = words.slice(start, start + length).join(" ");
        const singular = phrase.replace(/s$/u, "");
        const term = [phrase, singular].find((candidate) => candidate.length > 2 && this.translate(candidate, from, to));
        if (!term) continue;
        found.set(term, this.translate(term, from, to));
        start += length - 1;
        break;
      }
    }
    return [...found].map(([term, translation]) => ({ term, translation }));
  }

  /** The language, or "" when the phrase is unknown or exists in several languages. */
  detect(text: string): string {
    const languages = this.index.get(normalizePhrase(text));
    return languages?.size === 1 ? [...languages.keys()][0]! : "";
  }
}
