import { useState } from "react";
import type { PracticeContent } from "../api/types";
import { BilingualLine } from "./ConversationPractice";
import { ListenButton } from "./ListenButton";

export function InterviewQuestions({ topics }: { topics: PracticeContent["interview_topics"] }) {
  return (
    <>
      <h2>Job Interview Questions</h2>
      <p>Pick two or three questions that the interviewer hasn’t already answered. Practice asking them aloud before your interview.</p>
      {topics.map((topic) => (
        <section className="panel" key={topic.title}>
          <h3>{topic.title}</h3>
          <ol>{topic.questions.map((line) => <li key={line[0]}><BilingualLine line={line} /></li>)}</ol>
        </section>
      ))}
    </>
  );
}

export function MockInterview({ prompts }: { prompts: PracticeContent["mock_prompts"] }) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [language, setLanguage] = useState<"en" | "es">("en");
  const prompt = prompts[index];
  const column = language === "es" ? 1 : 0;
  const go = (next: number) => { setIndex(next); setRevealed(false); };
  return (
    <>
      <h2>Mock Apprenticeship Interview</h2>
      <p>Listen to the interviewer and answer aloud in your own words. Reveal the sample afterward to compare. Your voice is never recorded.</p>
      <label className="inline">Interview language
        <select value={language} onChange={(event) => { setLanguage(event.target.value as "en" | "es"); setRevealed(false); }}>
          <option value="en">English</option><option value="es">Español</option>
        </select>
      </label>
      <div className="panel" aria-live="polite">
        {!prompt ? (
          <>
            <h3>Practice interview complete</h3>
            <p>Try again with a partner and use examples from your own experience.</p>
            <button type="button" className="primary" onClick={() => go(0)}>Start again</button>
          </>
        ) : (
          <>
            <p className="eyebrow">Question {index + 1} of {prompts.length}</p>
            <h3 lang={language}>{prompt.question[column]}</h3>
            <div className="row">
              <ListenButton text={prompt.question[column]} language={language}>Listen to question</ListenButton>
              <button type="button" aria-expanded={revealed} onClick={() => setRevealed(!revealed)}>
                {revealed ? "Hide sample response" : "Reveal sample response"}
              </button>
            </div>
            {revealed && (
              <>
                <p><strong>Sample response</strong></p>
                <p lang={language}>{prompt.sample[column]}</p>
                <ListenButton text={prompt.sample[column]} language={language}>Listen to sample response</ListenButton>
              </>
            )}
            <div className="row">
              <button type="button" disabled={index === 0} onClick={() => go(index - 1)}>Previous question</button>
              <button type="button" className="primary" onClick={() => go(index + 1)}>
                {index === prompts.length - 1 ? "Finish interview" : "Next question"}
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
