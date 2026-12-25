import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "../api/client";
import type { AnswerResult, Attempt, LearnerState, LessonState, Resume, VocabularyTerm } from "../api/types";
import { shuffle } from "../lib/text";
import { readGuestState, writeGuestState } from "./guest";
import { useSession } from "./session";
import { useToast } from "./toast";

interface QuizTopic {
  title: string;
  lesson?: string;
  trade?: string;
  count: number;
  /** Candidate questions; guests draw from these, signed-in quizzes are drawn by the server. */
  pool: VocabularyTerm[];
}

interface Learner {
  state: LearnerState;
  isLoading: boolean;
  toggleSaved: (termId: number) => void;
  /** Grades one answer and updates the missed-terms list. */
  answer: (term: VocabularyTerm, language: string, text: string, attempt?: Attempt) => Promise<AnswerResult>;
  startQuiz: (topic: QuizTopic, language: string) => Promise<Attempt>;
  saveCard: (lesson: string, language: string, termId: number) => void;
  setResume: (resume: Resume) => void;
  addMissionReview: (termIds: number[]) => void;
  removeMissionReview: (termId: number) => void;
  completeMission: (missionId: number) => void;
}

const EMPTY: LearnerState = { saved: [], missed: {}, mission_review: [], lessons: [], resume: null };
const LearnerContext = createContext<Learner | null>(null);
const STATE = ["learner-state"];

const add = (ids: number[], id: number) => (ids.includes(id) ? ids : [...ids, id]);
const without = (ids: number[], id: number) => ids.filter((other) => other !== id);

function withLesson(
  state: LearnerState, lesson: string, language: string, changes: Partial<LessonState>,
): LearnerState {
  const matches = (row: LessonState) => row.lesson === lesson && row.language === language;
  const current = state.lessons.find(matches) ?? {
    lesson, language, card: null, attempt: null, last_score: null, last_total: null,
  };
  return { ...state, lessons: [...state.lessons.filter((row) => !matches(row)), { ...current, ...changes }] };
}

function withAnswer(state: LearnerState, termId: number, language: string, result: AnswerResult): LearnerState {
  const ids = state.missed[language] ?? [];
  const next = {
    ...state,
    missed: { ...state.missed, [language]: result.correct ? without(ids, termId) : add(ids, termId) },
  };
  const { attempt } = result;
  if (!attempt?.lesson) return next;
  return withLesson(next, attempt.lesson, language, {
    attempt,
    ...(attempt.completed_at ? { last_score: attempt.score, last_total: attempt.total } : {}),
  });
}

function gradeLocally(term: VocabularyTerm, text: string, attempt?: Attempt): AnswerResult {
  const correct = text === term.word;
  if (!attempt) return { correct, correct_answer: term.word, attempt: null };
  const answered_ids = add(attempt.answered_ids, term.id);
  const isNew = answered_ids !== attempt.answered_ids;
  return {
    correct,
    correct_answer: term.word,
    attempt: {
      ...attempt,
      answered_ids,
      score: attempt.score + Number(correct && isNew),
      completed_at: answered_ids.length === attempt.total ? new Date().toISOString() : null,
    },
  };
}

export function LearnerProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const toast = useToast();
  const client = useQueryClient();
  const [guest, setGuest] = useState(readGuestState);
  const server = useQuery({
    queryKey: STATE,
    queryFn: () => api<LearnerState>("progress/state/"),
    enabled: user !== null,
    staleTime: Number.POSITIVE_INFINITY,
  });

  // Signing out returns to whatever this browser holds for guests.
  const signedIn = user !== null;
  useEffect(() => {
    if (!signedIn) setGuest(readGuestState());
  }, [signedIn]);

  const update = useCallback(
    (change: (state: LearnerState) => LearnerState) => {
      if (signedIn) {
        client.setQueryData<LearnerState>(STATE, (state) => state && change(state));
      } else {
        setGuest((state) => {
          const next = change(state);
          writeGuestState(next);
          return next;
        });
      }
    },
    [signedIn, client],
  );

  /** Show the change at once, then save it; on failure, reload the truth and say so. */
  const sync = useCallback(
    (change: (state: LearnerState) => LearnerState, path: string, method: string, body?: unknown) => {
      update(change);
      if (!signedIn) return;
      api(path, { method, body }).catch(() => {
        toast("That change couldn’t be saved. Check your connection.");
        client.invalidateQueries({ queryKey: STATE });
      });
    },
    [update, signedIn, toast, client],
  );

  const state = signedIn ? (server.data ?? EMPTY) : guest;
  const value = useMemo<Learner>(
    () => ({
      state,
      isLoading: signedIn && server.isPending,
      toggleSaved: (id) => {
        const saved = state.saved.includes(id);
        sync(
          (s) => ({ ...s, saved: saved ? without(s.saved, id) : add(s.saved, id) }),
          `progress/favorites/${id}/`,
          saved ? "DELETE" : "PUT",
        );
      },
      answer: async (term, language, text, attempt) => {
        const result = signedIn
          ? await api<AnswerResult>("progress/answers/", {
              method: "POST",
              body: { term_id: term.id, language, answer: text, attempt_id: attempt?.id },
            })
          : gradeLocally(term, text, attempt);
        update((s) => withAnswer(s, term.id, language, result));
        if (signedIn) client.invalidateQueries({ queryKey: ["progress/summary/"] });
        return result;
      },
      startQuiz: async ({ title, lesson, trade, count, pool }, language) => {
        let attempt: Attempt;
        if (signedIn) {
          attempt = await api<Attempt>("progress/attempts/", {
            method: "POST",
            body: { language, count, ...(lesson ? { lesson } : { trade }) },
          });
        } else {
          const questions = shuffle(pool).slice(0, count);
          attempt = {
            id: Date.now(), title, language, lesson: lesson ?? null, answered_ids: [], score: 0,
            question_ids: questions.map((term) => term.id), total: questions.length, completed_at: null,
          };
        }
        if (lesson) update((s) => withLesson(s, lesson, language, { attempt }));
        return attempt;
      },
      saveCard: (lesson, language, card) =>
        sync(
          (s) => withLesson(s, lesson, language, { card, attempt: null }),
          `progress/lessons/${lesson}/${language}/`,
          "PUT",
          { card },
        ),
      setResume: (resume) => sync((s) => ({ ...s, resume }), "progress/resume/", "PUT", resume),
      addMissionReview: (ids) =>
        sync(
          (s) => ({ ...s, mission_review: ids.reduce(add, s.mission_review) }),
          "progress/mission-review/",
          "POST",
          { term_ids: ids },
        ),
      removeMissionReview: (id) =>
        sync(
          (s) => ({ ...s, mission_review: without(s.mission_review, id) }),
          `progress/mission-review/${id}/`,
          "DELETE",
        ),
      completeMission: (id) => sync((s) => s, `progress/missions/${id}/complete/`, "POST"),
    }),
    [state, signedIn, server.isPending, sync, update, client],
  );
  return <LearnerContext value={value}>{children}</LearnerContext>;
}

export function useLearner(): Learner {
  const learner = useContext(LearnerContext);
  if (!learner) throw new Error("useLearner must be used inside LearnerProvider");
  return learner;
}
