import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useVocabulary, type Vocabulary } from "../api/queries";
import { ListenButton } from "../components/ListenButton";
import { PageBlocks } from "../components/PageBlocks";
import { PracticeLanguage } from "../components/PracticeLanguage";
import { Question } from "../components/Question";
import { TermArt } from "../components/TermArt";
import { Loaded, Loading, PageTitle } from "../components/ui";
import { useLanguage } from "../state/language";
import { useLearner } from "../state/learner";

function Review({ vocabulary, language, onRestart }: { vocabulary: Vocabulary; language: string; onRestart: () => void }) {
  const { nameOf } = useLanguage();
  const { state, setResume } = useLearner();
  // Fixed at the start: correct answers leave the missed list while we walk through it.
  const [queue] = useState(() =>
    (state.missed[language] ?? []).flatMap((id) => vocabulary.byId.get(id) ?? []).filter((term) => term.word),
  );
  const [index, setIndex] = useState(() =>
    Math.max(0, queue.findIndex((term) => term.id === state.resume?.term_id)),
  );
  const [step, setStep] = useState<"study" | "retry" | "answered">("study");
  const remaining = state.missed[language]?.length ?? 0;
  const term = queue[index];

  if (!queue.length) {
    return (
      <>
        <p>No missed terms to review in this language.</p>
        <Link className="button" to="/quiz">Open Practice Quizzes</Link>
      </>
    );
  }
  if (!term) {
    return (
      <div role="status">
        <h2>Review complete</h2>
        <p>{remaining} still to review in {nameOf(language)}.</p>
        {remaining
          ? <button type="button" className="primary" onClick={onRestart}>Review remaining terms</button>
          : <Link className="button" to="/quiz">Back to Practice Quizzes</Link>}
      </div>
    );
  }
  return (
    <>
      <p className="eyebrow">Review {index + 1} of {queue.length}</p>
      {step === "study" ? (
        <>
          <TermArt key={term.id} term={term} />
          <h2>{term.en}</h2>
          <details key={`details-${term.id}`}>
            <summary>Reveal translation and pronunciation</summary>
            <p lang={language} dir="auto">{term.word}</p>
            <div className="row">
              <ListenButton text={term.en} language="en">Listen in English</ListenButton>
              <ListenButton text={term.word} language={language}>Listen in {nameOf(language)}</ListenButton>
            </div>
          </details>
          <button type="button" className="primary" onClick={() => {
            setResume({ view: "missed", language, term_id: term.id });
            setStep("retry");
          }}>Retry this term</button>
        </>
      ) : (
        <>
          <Question key={term.id} term={term} terms={vocabulary.terms} language={language} onAnswered={() => setStep("answered")} />
          <button type="button" className="primary" disabled={step !== "answered"} onClick={() => { setIndex(index + 1); setStep("study"); }}>Continue</button>
        </>
      )}
    </>
  );
}

export function MissedPage() {
  const { practice, languages } = useLanguage();
  const { isLoading } = useLearner();
  const [params, setParams] = useSearchParams();
  const requested = params.get("language");
  const language = languages.some(({ code }) => code === requested && code !== "en") ? requested! : practice;
  const vocabulary = useVocabulary(language);
  const [round, setRound] = useState(0);
  return (
    <>
      <PageTitle lead="Retry terms you missed in lessons and quizzes. A correct answer clears the term from this language’s list.">
        Practice Missed Terms
      </PageTitle>
      <section className="panel narrow">
        <div className="toolbar"><PracticeLanguage value={language} onChange={(code) => setParams({ language: code })} /></div>
        {isLoading ? <Loading /> : (
          <Loaded query={vocabulary}>
            {(data) => <Review key={`${language}-${round}`} vocabulary={data} language={language} onRestart={() => setRound(round + 1)} />}
          </Loaded>
        )}
      </section>
      <PageBlocks page="missed" />
    </>
  );
}
