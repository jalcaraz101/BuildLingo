import type { VocabularyTerm } from "../api/types";
import { searchNorm, shuffle } from "./text";

/** The answer plus up to three distinct distractors, shuffled. */
export function buildChoices(term: VocabularyTerm, terms: VocabularyTerm[]): string[] {
  const distractors = new Set(terms.map((other) => other.word).filter(Boolean));
  distractors.delete(term.word);
  return shuffle([term.word, ...shuffle([...distractors]).slice(0, 3)]);
}

export interface ChoiceQuestion {
  term: VocabularyTerm;
  options: string[];
}

/**
 * Printed multiple-choice questions. Prefers distractors from the same trade and never offers one
 * that shares any label with the answer, so an answer key is always unambiguous.
 */
export function buildChoiceQuestions(
  pool: VocabularyTerm[],
  terms: VocabularyTerm[],
  trade: string,
): ChoiceQuestion[] {
  const labels = (term: VocabularyTerm) =>
    [term.en, term.word, term.es, term.alt]
      .flatMap((label) => label.split(/[;/]/))
      .map((word) => searchNorm(word).trim())
      .filter(Boolean);
  const ranked = [
    ...shuffle(terms.filter((term) => term.trades.includes(trade))),
    ...shuffle(terms.filter((term) => !term.trades.includes(trade))),
  ];
  return pool.map((term, index) => {
    const options = [term.word];
    const used = new Set(labels(term));
    for (let step = 0; step < ranked.length && options.length < 4; step++) {
      const other = ranked[(index + step) % ranked.length]!;
      const names = labels(other);
      if (!other.word || names.some((name) => used.has(name))) continue;
      names.forEach((name) => used.add(name));
      options.push(other.word);
    }
    return { term, options: shuffle(options) };
  });
}
