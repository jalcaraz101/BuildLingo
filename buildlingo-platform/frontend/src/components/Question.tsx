import { useEffect, useRef, useState } from "react";
import { ApiError } from "../api/client";
import type { AnswerResult, Attempt, VocabularyTerm } from "../api/types";
import { buildChoices } from "../lib/quiz";
import { useLanguage } from "../state/language";
import { useLearner } from "../state/learner";
import { ListenButton } from "./ListenButton";

/** One multiple-choice question. Give it a `key` per question so its state resets. */
export function Question({ term, terms, language, attempt, onAnswered }: {
  term: VocabularyTerm;
  terms: VocabularyTerm[];
  language: string;
  attempt?: Attempt;
  onAnswered: (result: AnswerResult) => void;
}) {
  const { nameOf } = useLanguage();
  const { answer } = useLearner();
  const [choices] = useState(() => buildChoices(term, terms));
  const [chosen, setChosen] = useState<string | null>(null);
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  const choose = async (choice: string) => {
    setChosen(choice);
    setError("");
    try {
      const graded = await answer(term, language, choice, attempt);
      setResult(graded);
      onAnswered(graded);
    } catch (caught) {
      setChosen(null);
      setError(caught instanceof ApiError ? caught.message : "That answer couldn’t be saved. Try again.");
    }
  };

  const appearance = (choice: string) => {
    if (!result) return "";
    if (choice === result.correct_answer) return "correct";
    return choice === chosen ? "incorrect" : "";
  };

  return (
    <div className="question">
      <h2 ref={heading} tabIndex={-1}>What is “{term.en}” in {nameOf(language)}?</h2>
      <div className="answers">
        {choices.map((choice) => (
          <button
            key={choice} type="button" dir="auto" lang={language} className={appearance(choice)}
            disabled={chosen !== null} onClick={() => choose(choice)}
          >
            {choice}
          </button>
        ))}
      </div>
      <div role="status">
        {result && (
          <p className={result.correct ? "good-text" : "retry-text"}>
            {result.correct ? "Correct!" : `Review this answer: ${result.correct_answer}`}
          </p>
        )}
        {error && <p className="error-text">{error}</p>}
      </div>
      {result && (
        <div className="row">
          <ListenButton text={term.en} language="en">Listen in English</ListenButton>
          <ListenButton text={result.correct_answer} language={language}>Listen in {nameOf(language)}</ListenButton>
        </div>
      )}
    </div>
  );
}
