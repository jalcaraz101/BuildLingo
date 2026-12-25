import { useState } from "react";
import { Link } from "react-router-dom";
import { useMeta, useVocabulary, type Vocabulary } from "../api/queries";
import type { VocabularyTerm } from "../api/types";
import { ContinueLearning } from "../components/ContinueLearning";
import { PageBlocks } from "../components/PageBlocks";
import { PracticeLanguage } from "../components/PracticeLanguage";
import { Question } from "../components/Question";
import { Empty, Loaded, PageTitle } from "../components/ui";
import { useLanguage } from "../state/language";
import { termsForTrade } from "./FlashcardsPage";

const pick = (pool: VocabularyTerm[]) => pool[Math.floor(Math.random() * pool.length)];

function EndlessQuiz({ vocabulary, trade, language }: { vocabulary: Vocabulary; trade: string; language: string }) {
  const pool = termsForTrade(vocabulary, trade);
  const [term, setTerm] = useState(() => pick(pool));
  const [answered, setAnswered] = useState(false);
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const number = score.total + (answered ? 0 : 1);
  if (!term) return <Empty>No quiz terms for this trade. Choose another trade or language.</Empty>;
  return (
    <>
      <p className="eyebrow">Question {number} · Score {score.correct}/{score.total}</p>
      <Question
        key={`${term.id}-${number}`} term={term} terms={vocabulary.terms} language={language}
        onAnswered={(result) => {
          setAnswered(true);
          setScore({ correct: score.correct + Number(result.correct), total: score.total + 1 });
        }}
      />
      <button type="button" className="primary" disabled={!answered} onClick={() => { setTerm(pick(pool)); setAnswered(false); }}>
        Next question
      </button>
    </>
  );
}

export function QuizPage() {
  const { practice, t, tradeName } = useLanguage();
  const trades = useMeta().data?.trades ?? [];
  const vocabulary = useVocabulary(practice);
  const [trade, setTrade] = useState("");
  return (
    <>
      <PageTitle
        lead="Choose the correct translation for each English construction term."
        actions={<><ContinueLearning /><Link className="button" to="/missed">Practice missed terms</Link></>}
      >
        Practice Quizzes
      </PageTitle>
      <section className="panel narrow">
        <div className="toolbar">
          <label className="inline">Trade
            <select value={trade} onChange={(event) => setTrade(event.target.value)}>
              <option value="">{t("All trades")}</option>
              {trades.map((item) => <option key={item.slug} value={item.slug}>{tradeName(item)}</option>)}
            </select>
          </label>
          <PracticeLanguage />
        </div>
        <Loaded query={vocabulary}>
          {(data) => <EndlessQuiz key={`${trade}-${practice}`} vocabulary={data} trade={trade} language={practice} />}
        </Loaded>
      </section>
      <PageBlocks page="quiz" />
    </>
  );
}
