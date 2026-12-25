import { useState } from "react";
import { useMeta, useVocabulary, type Vocabulary } from "../api/queries";
import type { Attempt, VocabularyTerm } from "../api/types";
import { PageBlocks } from "../components/PageBlocks";
import { PracticeLanguage } from "../components/PracticeLanguage";
import { QuizRunner } from "../components/QuizRunner";
import { ErrorNote, Loaded, PageTitle } from "../components/ui";
import { shuffle } from "../lib/text";
import { useLanguage } from "../state/language";
import { useLearner } from "../state/learner";
import { Deck, termsForTrade } from "./FlashcardsPage";

function TradeLesson({ vocabulary, trade, title, count, language }: {
  vocabulary: Vocabulary; trade: string; title: string; count: number; language: string;
}) {
  const { startQuiz } = useLearner();
  const pool = termsForTrade(vocabulary, trade);
  const [cards, setCards] = useState<VocabularyTerm[]>(() => shuffle(pool).slice(0, count));
  const [round, setRound] = useState(0);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [error, setError] = useState<unknown>(null);

  const begin = () => {
    setError(null);
    startQuiz({ title, trade, count, pool }, language).then(setAttempt, setError);
  };
  const generate = () => { setCards(shuffle(pool).slice(0, count)); setRound(round + 1); setAttempt(null); };

  if (attempt) {
    return (
      <QuizRunner key={attempt.id} attempt={attempt} vocabulary={vocabulary}>
        <button type="button" className="primary" onClick={begin}>New quiz</button>
        <button type="button" onClick={() => setAttempt(null)}>Back to cards</button>
      </QuizRunner>
    );
  }
  return (
    <>
      <Deck key={round} cards={cards} language={language} />
      <div className="row">
        <button type="button" onClick={generate}>Generate new cards</button>
        <button type="button" className="primary" disabled={!pool.length} onClick={begin}>Quiz this trade</button>
      </div>
      {error ? <ErrorNote error={error} /> : null}
    </>
  );
}

export function TradePage() {
  const { practice, tradeName } = useLanguage();
  const trades = useMeta().data?.trades ?? [];
  const vocabulary = useVocabulary(practice);
  const [selected, setSelected] = useState("");
  const [count, setCount] = useState(10);
  const trade = trades.find((item) => item.slug === selected) ?? trades[0];
  return (
    <>
      <PageTitle lead="Choose a trade and the number of terms, then study the cards or take a quiz.">Trade Learning</PageTitle>
      <section className="panel">
        <div className="toolbar">
          <label className="inline">Trade
            <select value={trade?.slug ?? ""} onChange={(event) => setSelected(event.target.value)}>
              {trades.map((item) => <option key={item.slug} value={item.slug}>{tradeName(item)}</option>)}
            </select>
          </label>
          <label className="inline">Terms
            <select value={count} onChange={(event) => setCount(Number(event.target.value))}>
              {[10, 20, 30].map((size) => <option key={size}>{size}</option>)}
            </select>
          </label>
          <PracticeLanguage />
        </div>
        <Loaded query={vocabulary}>
          {(data) => trade && (
            <TradeLesson
              key={`${trade.slug}-${count}-${practice}`} vocabulary={data} trade={trade.slug} title={trade.name}
              count={count} language={practice}
            />
          )}
        </Loaded>
      </section>
      <PageBlocks page="trade" />
    </>
  );
}
