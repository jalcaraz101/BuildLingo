import { type ReactNode, useState } from "react";
import type { Attempt } from "../api/types";
import type { Vocabulary } from "../api/queries";
import { Question } from "./Question";

/** Works through an attempt's unanswered questions, then shows the score. Resumable. */
export function QuizRunner({ attempt: initial, vocabulary, children }: {
  attempt: Attempt;
  vocabulary: Vocabulary;
  /** Actions shown with the final score. */
  children: ReactNode;
}) {
  const [attempt, setAttempt] = useState(initial);
  const [pending, setPending] = useState<Attempt | null>(null);
  const nextId = attempt.question_ids.find((id) => !attempt.answered_ids.includes(id));
  const term = nextId === undefined ? undefined : vocabulary.byId.get(nextId);

  if (attempt.completed_at || !term) {
    return (
      <div role="status">
        <h2>Quiz complete</h2>
        <p>You answered {attempt.score} of {attempt.total} correctly.</p>
        <div className="row">{children}</div>
      </div>
    );
  }
  const number = attempt.answered_ids.length + 1;
  return (
    <>
      <p className="eyebrow">Question {number} of {attempt.total}</p>
      <Question
        key={term.id} term={term} terms={vocabulary.terms} language={attempt.language} attempt={attempt}
        onAnswered={(result) => setPending(result.attempt)}
      />
      <button
        type="button" className="primary" disabled={!pending}
        onClick={() => { if (pending) { setAttempt(pending); setPending(null); } }}
      >
        {number === attempt.total ? "See results" : "Next question"}
      </button>
    </>
  );
}
