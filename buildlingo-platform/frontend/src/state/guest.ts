import type { Attempt, LearnerState, LessonState, Resume } from "../api/types";
import { readIds, readJson, readText, writeText } from "../lib/storage";

/**
 * Progress for people who are not signed in. Uses the legacy app's own localStorage keys, so if the
 * new app is served from the same address, existing learners keep their saved and missed terms.
 */
const SAVED = "buildlingoSaved";
const MISSED = "bl.quiz.missed.";
const MISSION_REVIEW = "buildlingoMissionReview";
const COMPLETED = "bl.apprentice.completed.";
const LESSONS = "bl.guest.lessons";
const RESUME = "bl.guest.resume";

type LessonMap = Record<string, { card: number | null; attempt: Attempt | null }>;
const isLessonMap = (value: unknown): value is LessonMap =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isResume = (value: unknown): value is Resume | null =>
  typeof value === "object" && value !== null && "view" in value && "language" in value;

function keysWithPrefix(prefix: string): string[] {
  try {
    return Object.keys(localStorage).filter((key) => key.startsWith(prefix));
  } catch {
    return [];
  }
}

export function readGuestState(): LearnerState {
  const missed: LearnerState["missed"] = {};
  for (const key of keysWithPrefix(MISSED)) {
    const ids = readIds(key);
    if (ids.length) missed[key.slice(MISSED.length)] = ids;
  }
  const lessons = new Map<string, LessonState>();
  const lessonFor = (id: string) => {
    const [language = "", lesson = ""] = id.split(".");
    const state = lessons.get(id) ?? {
      lesson, language, card: null, attempt: null, last_score: null, last_total: null,
    };
    lessons.set(id, state);
    return state;
  };
  for (const [id, value] of Object.entries(readJson(LESSONS, isLessonMap, {}))) {
    Object.assign(lessonFor(id), value);
  }
  for (const key of keysWithPrefix(COMPLETED)) {
    const match = /^(\d+) of (\d+)$/.exec(readText(key) ?? "");
    if (!match) continue;
    Object.assign(lessonFor(key.slice(COMPLETED.length)), {
      last_score: Number(match[1]),
      last_total: Number(match[2]),
    });
  }
  return {
    saved: readIds(SAVED),
    missed,
    mission_review: readIds(MISSION_REVIEW),
    lessons: [...lessons.values()],
    resume: readJson(RESUME, isResume, null),
  };
}

export function writeGuestState(state: LearnerState) {
  writeText(SAVED, JSON.stringify(state.saved));
  writeText(MISSION_REVIEW, JSON.stringify(state.mission_review));
  for (const [language, ids] of Object.entries(state.missed)) {
    writeText(MISSED + language, JSON.stringify(ids));
  }
  const lessons: LessonMap = {};
  for (const row of state.lessons) {
    const id = `${row.language}.${row.lesson}`;
    lessons[id] = { card: row.card, attempt: row.attempt };
    if (row.last_score !== null) writeText(COMPLETED + id, `${row.last_score} of ${row.last_total}`);
  }
  writeText(LESSONS, JSON.stringify(lessons));
  writeText(RESUME, JSON.stringify(state.resume));
}

export function clearGuestState() {
  for (const key of [SAVED, MISSION_REVIEW, LESSONS, RESUME, ...keysWithPrefix(MISSED), ...keysWithPrefix(COMPLETED)]) {
    writeText(key, null);
  }
}

/** The parts of guest progress that an account can absorb. */
export function guestImport() {
  const { saved, missed, mission_review } = readGuestState();
  const count = saved.length + mission_review.length + Object.values(missed).flat().length;
  return { count, body: { saved, missed, mission_review } };
}
