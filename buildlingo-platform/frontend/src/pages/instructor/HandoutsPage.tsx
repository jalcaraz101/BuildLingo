import { type ReactNode, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMeta, useVocabulary, type Vocabulary } from "../../api/queries";
import { PrintArea, printHandout } from "../../components/Handout";
import { PageBlocks } from "../../components/PageBlocks";
import { PracticeLanguage } from "../../components/PracticeLanguage";
import { Empty, Loaded, PageTitle } from "../../components/ui";
import { downloadHandout } from "../../lib/files";
import { buildChoiceQuestions } from "../../lib/quiz";
import { shuffle } from "../../lib/text";
import { useLanguage } from "../../state/language";
import { termsForTrade } from "../FlashcardsPage";

const VERSIONS = {
  handout: "Vocabulary handout",
  student: "Written assessment without answer key",
  instructor: "Written assessment with answer key",
  "mc-student": "Multiple-choice assessment without answer key",
  "mc-instructor": "Multiple-choice assessment with answer key",
} as const;
type Version = keyof typeof VERSIONS;

function LessonSheet({ vocabulary, trade, title, count, language, version }: {
  vocabulary: Vocabulary; trade: string; title: string; count: number; language: string; version: Version;
}) {
  const { nameOf } = useLanguage();
  const sheet = useRef<HTMLDivElement>(null);
  const generate = () => {
    const terms = shuffle(termsForTrade(vocabulary, trade)).slice(0, count);
    return { terms, choices: buildChoiceQuestions(terms, vocabulary.terms, trade) };
  };
  // Held in state so every print version of one lesson has the same questions in the same order.
  const [lesson, setLesson] = useState(generate);
  const name = nameOf(language);
  if (!lesson.terms.length) return <Empty>No terms for this trade in {name}. Choose another trade or language.</Empty>;

  const vocabularyList = (
    <ol>
      {lesson.terms.map((term) => (
        <li key={term.id}><strong>{term.en}</strong> — <span lang={language}>{term.word}</span>{language === "es" && term.alt && ` (${term.alt})`}</li>
      ))}
    </ol>
  );
  const written = (
    <>
      <h2>Assessment</h2>
      <p>Write each term in {name}.</p>
      <ol>{lesson.terms.map((term) => <li key={term.id}>{term.en} __________________</li>)}</ol>
    </>
  );
  const choice = (
    <>
      <h2>Multiple-choice assessment</h2>
      <p>Circle the {name} equivalent for each term.</p>
      <ol>
        {lesson.choices.map(({ term, options }) => (
          <li key={term.id}><strong>{term.en}</strong><ol type="A">{options.map((option) => <li key={option} lang={language}>{option}</li>)}</ol></li>
        ))}
      </ol>
    </>
  );
  const key = (rows: ReactNode) => <section className="answer-key"><h2>Answer key</h2>{rows}</section>;
  const content: Record<Version, ReactNode> = {
    handout: <>{vocabularyList}{written}</>,
    student: written,
    instructor: <>{written}{key(vocabularyList)}</>,
    "mc-student": choice,
    "mc-instructor": (
      <>
        {choice}
        {key(
          <ol>
            {lesson.choices.map(({ term, options }) => (
              <li key={term.id}>{term.en} — {String.fromCharCode(65 + options.indexOf(term.word))}. {term.word}</li>
            ))}
          </ol>,
        )}
      </>
    ),
  };
  const body = <><h1>{title}</h1><p>BuildLingo CITF · English / {name}</p>{content[version]}</>;
  const filename = `BuildLingo-${trade}-${version}.html`;
  return (
    <>
      <div className="row">
        <button type="button" onClick={() => setLesson(generate())}>Generate</button>
        <button type="button" className="primary" onClick={() => printHandout(sheet)}>Print</button>
        <button type="button" onClick={() => sheet.current && downloadHandout(sheet.current, "BuildLingo handout", filename)}>Download printable file</button>
      </div>
      <div className="sheet" ref={sheet}>{body}</div>
      <PrintArea>{body}</PrintArea>
    </>
  );
}

export function HandoutsPage() {
  const { practice } = useLanguage();
  const trades = useMeta().data?.trades ?? [];
  const vocabulary = useVocabulary(practice);
  const [selected, setSelected] = useState("");
  const [count, setCount] = useState(10);
  const [version, setVersion] = useState<Version>("handout");
  const trade = trades.find((item) => item.slug === selected) ?? trades[0];
  return (
    <>
      <PageTitle lead="Create vocabulary handouts and assessments to print." actions={<Link className="button" to="/handouts/packs">Instructor Print Packs</Link>}>Instructor Mode</PageTitle>
      <section className="panel">
        <div className="toolbar">
          <label className="inline">Trade<select value={trade?.slug ?? ""} onChange={(event) => setSelected(event.target.value)}>{trades.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
          <label className="inline">Terms<select value={count} onChange={(event) => setCount(Number(event.target.value))}>{[10, 20, 30].map((size) => <option key={size}>{size}</option>)}</select></label>
          <PracticeLanguage />
          <label className="inline">Print version
            <select value={version} onChange={(event) => setVersion(event.target.value as Version)}>
              {Object.entries(VERSIONS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
        <Loaded query={vocabulary}>
          {(data) => trade && <LessonSheet key={`${trade.slug}-${count}-${practice}`} vocabulary={data} trade={trade.slug} title={trade.name} count={count} language={practice} version={version} />}
        </Loaded>
      </section>
      <PageBlocks page="instructor" />
    </>
  );
}
