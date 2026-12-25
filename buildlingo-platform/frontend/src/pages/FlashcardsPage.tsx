import { useState } from "react";
import { useMeta, useVocabulary, type Vocabulary } from "../api/queries";
import { ListenButton } from "../components/ListenButton";
import { PageBlocks } from "../components/PageBlocks";
import { PracticeLanguage } from "../components/PracticeLanguage";
import { TermArt } from "../components/TermArt";
import { JobsiteNotes } from "../components/TermCard";
import { Empty, Loaded, PageTitle } from "../components/ui";
import type { VocabularyTerm } from "../api/types";
import { readText, writeText } from "../lib/storage";
import { useLanguage } from "../state/language";

const CATEGORY = "bl.flashcards.category";

/** Shows a deck one card at a time. */
export function Deck({ cards, language }: { cards: VocabularyTerm[]; language: string }) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const term = cards[index % cards.length];
  if (!term) return <Empty>No flashcards are available for this choice. Choose another category.</Empty>;
  const side = flipped ? { text: term.word, language } : { text: term.en, language: "en" };
  return (
    <div className="deck">
      <TermArt key={term.id} term={term} />
      <h2 lang={side.language} dir="auto" aria-live="polite">{side.text}</h2>
      <JobsiteNotes notes={term.notes} />
      <p className="muted">Card {index + 1} of {cards.length}</p>
      <div className="row">
        <button type="button" className="primary" onClick={() => setFlipped(!flipped)}>Flip</button>
        <button type="button" onClick={() => { setIndex((index + 1) % cards.length); setFlipped(false); }}>Next</button>
        <ListenButton text={side.text} language={side.language}>Listen</ListenButton>
      </div>
    </div>
  );
}

export const termsForTrade = ({ terms }: Vocabulary, trade: string) =>
  terms.filter((term) => term.word && (!trade || term.trades.includes(trade)));

export function FlashcardsPage() {
  const { practice, tradeName } = useLanguage();
  const trades = useMeta().data?.trades ?? [];
  const vocabulary = useVocabulary(practice);
  const [stored, setTrade] = useState(() => readText(CATEGORY) ?? "");
  const trade = trades.some((item) => item.slug === stored) ? stored : "";
  return (
    <>
      <PageTitle>Flashcards</PageTitle>
      <section className="panel">
        <div className="toolbar">
          <label className="inline">Category
            <select value={trade} onChange={(event) => { setTrade(event.target.value); writeText(CATEGORY, event.target.value); }}>
              <option value="">All categories</option>
              {trades.map((item) => <option key={item.slug} value={item.slug}>{tradeName(item)}</option>)}
            </select>
          </label>
          <PracticeLanguage />
        </div>
        <Loaded query={vocabulary}>
          {(data) => <Deck key={`${trade}-${practice}`} cards={termsForTrade(data, trade)} language={practice} />}
        </Loaded>
      </section>
      <PageBlocks page="flash" />
    </>
  );
}
