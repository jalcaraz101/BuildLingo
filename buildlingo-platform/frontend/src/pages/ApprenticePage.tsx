import { type ReactNode, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { usePracticeContent, useVocabulary, type Vocabulary } from "../api/queries";
import type { Attempt, Lesson, PracticeContent } from "../api/types";
import { ConversationPractice } from "../components/ConversationPractice";
import { InterviewQuestions, MockInterview } from "../components/InterviewPractice";
import { ListenButton } from "../components/ListenButton";
import { PageBlocks } from "../components/PageBlocks";
import { PracticeLanguage } from "../components/PracticeLanguage";
import { QuizRunner } from "../components/QuizRunner";
import { TermArt } from "../components/TermArt";
import { ErrorNote, Loaded, Loading, PageTitle } from "../components/ui";
import { readText, writeText } from "../lib/storage";
import { useLanguage } from "../state/language";
import { useLearner } from "../state/learner";

const LESSON = "bl.apprentice.lesson";
const QUIZ_LENGTH = 5;

function LessonActivity({ lesson, isFirst, vocabulary, language, autoStart }: {
  lesson: Lesson; isFirst: boolean; vocabulary: Vocabulary; language: string; autoStart: boolean;
}) {
  const { nameOf } = useLanguage();
  const { state, startQuiz, saveCard, setResume } = useLearner();
  const cards = lesson.term_ids.flatMap((id) => vocabulary.byId.get(id) ?? []).filter((term) => term.word);
  const saved = state.lessons.find((row) => row.lesson === lesson.slug && row.language === language);
  const savedCard = cards.findIndex((term) => term.id === saved?.card);
  const kind = lesson.kind.toLowerCase();

  const [started, setStarted] = useState(autoStart);
  const [index, setIndex] = useState(Math.max(0, savedCard));
  const [attempt, setAttempt] = useState<Attempt | null>(saved?.attempt ?? null);
  const [error, setError] = useState<unknown>(null);
  const term = cards[index];

  const showCard = (next: number) => {
    setAttempt(null);
    setIndex(next);
    saveCard(lesson.slug, language, cards[next]!.id);
    setResume({ view: "apprentice", language, lesson: lesson.slug });
  };
  const begin = () => {
    setStarted(true);
    if (!attempt) showCard(index);
  };
  const quiz = () => {
    setError(null);
    setResume({ view: "apprentice", language, lesson: lesson.slug });
    startQuiz({ title: lesson.title, lesson: lesson.slug, count: QUIZ_LENGTH, pool: cards }, language)
      .then(setAttempt, setError);
  };

  if (!term) return <p>This lesson has no cards in {nameOf(language)}. You can still open the conversations and interviews.</p>;

  const lastScore = saved?.last_score != null && (
    <p className="muted">Last quiz score: {saved.last_score} of {saved.last_total}</p>
  );
  if (!started) {
    const position = attempt?.completed_at ? "Quiz complete"
      : attempt ? `Quiz question ${attempt.answered_ids.length + 1} of ${attempt.total}`
      : savedCard >= 0 ? `${lesson.kind} ${savedCard + 1} of ${cards.length}`
      : `${cards.length} practice cards`;
    const label = attempt?.completed_at ? "View Quiz Results"
      : attempt || savedCard >= 0 ? "Resume Lesson"
      : isFirst ? "Start First Lesson" : "Start Lesson";
    return (
      <>
        <div className="panel row between"><strong>{position}</strong><button type="button" className="primary" onClick={begin}>{label}</button></div>
        {lastScore}
      </>
    );
  }
  if (attempt) {
    return (
      <div className="panel">
        <QuizRunner key={attempt.id} attempt={attempt} vocabulary={vocabulary}>
          <button type="button" className="primary" onClick={() => showCard(0)}>Review lesson</button>
          <Link className="button" to={`/missed?language=${language}`}>Practice missed terms</Link>
        </QuizRunner>
      </div>
    );
  }
  return (
    <div className="panel">
      <p className="eyebrow">{lesson.kind} {index + 1} of {cards.length}</p>
      <TermArt key={term.id} term={term} />
      <div aria-live="polite">
        <h2 lang="en">{term.en}</h2>
        <p className="translation" lang={language} dir="auto">{term.word}</p>
        {lesson.kind === "Card" && <p lang="en">{term.definition}</p>}
      </div>
      <div className="row">
        <ListenButton text={term.en} language="en">Listen in English</ListenButton>
        <ListenButton text={term.word} language={language}>Listen in {nameOf(language)}</ListenButton>
      </div>
      <div className="row">
        <button type="button" disabled={index === 0} onClick={() => showCard(index - 1)}>Previous {kind}</button>
        <button type="button" disabled={index === cards.length - 1} onClick={() => showCard(index + 1)}>Next {kind}</button>
        <button type="button" className="primary" onClick={quiz}>Start quick quiz</button>
      </div>
      {error ? <ErrorNote error={error} onRetry={quiz} /> : null}
    </div>
  );
}

type Extra = "foreman" | "interview" | "union" | "mock";

function Extras({ content, extra, onOpen }: { content: PracticeContent; extra: Extra; onOpen: (extra: Extra | null) => void }) {
  const views: Record<Extra, [back: Extra | null, label: string, view: ReactNode]> = {
    foreman: [null, "Back to apprentice lessons",
      <ConversationPractice key="foreman" title="Conversations with the Foreman"
        scenarios={content.scenarios.filter((item) => item.kind === "foreman")}
        instructions="Take the apprentice role while a partner reads the foreman’s lines. Try the Spanish before you reveal it, then switch roles." />],
    interview: [null, "Back to apprentice lessons", <InterviewQuestions key="interview" topics={content.interview_topics} />],
    union: ["interview", "Back to interview questions",
      <ConversationPractice key="union" title="Union Apprenticeship Conversations"
        scenarios={content.scenarios.filter((item) => item.kind === "apprenticeship")}
        instructions="Practice with a partner. Take the Apprentice role, then switch roles and try the Spanish before revealing it." />],
    mock: ["interview", "Back to interview questions", <MockInterview key="mock" prompts={content.mock_prompts} />],
  };
  const [back, label, view] = views[extra];
  return (
    <section className="panel">
      <div className="row">
        <button type="button" onClick={() => onOpen(back)}>{label}</button>
        {extra === "interview" && (
          <>
            <button type="button" onClick={() => onOpen("union")}>Union Apprenticeship Conversations</button>
            <button type="button" onClick={() => onOpen("mock")}>Mock Apprenticeship Interview</button>
          </>
        )}
      </div>
      {view}
    </section>
  );
}

export function ApprenticePage() {
  const { practice, setPractice, languages } = useLanguage();
  const { isLoading } = useLearner();
  const [params, setParams] = useSearchParams();
  const content = usePracticeContent();
  const requested = params.get("language");
  const language = languages.some(({ code }) => code === requested && code !== "en") ? requested! : practice;
  const vocabulary = useVocabulary(language);
  const [extra, setExtra] = useState<Extra | null>(null);
  const choose = (lesson: string, code: string) => {
    writeText(LESSON, lesson);
    if (code !== practice) setPractice(code);
    setParams({ lesson, language: code });
  };
  return (
    <>
      <PageTitle>Start Here for Apprentices</PageTitle>
      <Loaded query={content}>
        {(data) => {
          if (extra) return <Extras content={data} extra={extra} onOpen={setExtra} />;
          const slug = params.get("lesson") ?? readText(LESSON);
          const lesson = data.lessons.find((item) => item.slug === slug) ?? data.lessons[0]!;
          return (
            <section className="panel">
              <div className="toolbar">
                <label className="inline">Lesson
                  <select value={lesson.slug} onChange={(event) => choose(event.target.value, language)}>
                    {data.lessons.map((item) => <option key={item.slug} value={item.slug}>{item.title}</option>)}
                  </select>
                </label>
                <PracticeLanguage value={language} onChange={(code) => choose(lesson.slug, code)} />
              </div>
              <p>{lesson.description}</p>
              {isLoading ? <Loading /> : (
                <Loaded query={vocabulary}>
                  {(words) => (
                    <LessonActivity
                      key={`${lesson.slug}-${language}`} lesson={lesson} isFirst={lesson === data.lessons[0]}
                      vocabulary={words} language={language} autoStart={params.has("resume")}
                    />
                  )}
                </Loaded>
              )}
              <h3>Conversation and interview practice</h3>
              <div className="row">
                <button type="button" onClick={() => setExtra("foreman")}>Conversations with the Foreman</button>
                <button type="button" onClick={() => setExtra("interview")}>Job Interview Questions</button>
              </div>
            </section>
          );
        }}
      </Loaded>
      <PageBlocks page="apprentice" />
    </>
  );
}
