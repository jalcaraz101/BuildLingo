import { type FormEvent, useEffect, useRef, useState } from "react";
import { useVocabulary, type Vocabulary } from "../api/queries";
import type { Mission } from "../api/types";
import { shuffle } from "../lib/text";
import { useLearner } from "../state/learner";
import { ListenButton } from "./ListenButton";
import { TermImage } from "./TermArt";
import { Loaded } from "./ui";

export function MissionPractice({ missions }: { missions: Mission[] }) {
  const vocabulary = useVocabulary("es");
  const [selected, setSelected] = useState(missions[0]!.id);
  const [round, setRound] = useState(0);
  const mission = missions.find((item) => item.id === selected) ?? missions[0]!;
  return (
    <>
      <label className="inline">Jobsite mission
        <select value={mission.id} onChange={(event) => setSelected(Number(event.target.value))}>
          {missions.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </label>
      <Loaded query={vocabulary}>
        {(data) => (
          <>
            <h2>{mission.title}</h2>
            <MissionSteps key={`${mission.id}-${round}`} mission={mission} vocabulary={data} onRestart={() => setRound(round + 1)} />
            <MissionReview vocabulary={data} />
          </>
        )}
      </Loaded>
    </>
  );
}

function MissionSteps({ mission, vocabulary, onRestart }: {
  mission: Mission; vocabulary: Vocabulary; onRestart: () => void;
}) {
  const { addMissionReview, completeMission } = useLearner();
  const [step, setStep] = useState<"items" | "reply" | "done">("items");
  const [feedback, setFeedback] = useState<{ correct: boolean; text: string } | null>(null);
  const [replies] = useState(() => shuffle(mission.replies));
  const heading = useRef<HTMLHeadingElement>(null);
  const [english, spanish] = mission.line;
  const correctReply = mission.replies[0]!;

  useEffect(() => { if (step !== "items") heading.current?.focus(); }, [step]);

  const checkItems = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const chosen = new Set(new FormData(event.currentTarget).getAll("item").map(Number));
    const targets = mission.items.filter((item) => item.target).map((item) => item.term_id);
    if (chosen.size !== targets.length) {
      setFeedback({ correct: false, text: "Try again. Select two items, then check your choices." });
      return;
    }
    const missed = targets.filter((id) => !chosen.has(id));
    if (missed.length) {
      // Both the overlooked items and the ones confused for them are worth reviewing.
      addMissionReview([...missed, ...[...chosen].filter((id) => !targets.includes(id))]);
      setFeedback({ correct: false, text: `Try again. ${mission.explanation}` });
      return;
    }
    setFeedback({ correct: true, text: `Correct! ${mission.explanation}` });
  };

  const checkReply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (new FormData(event.currentTarget).get("reply") !== correctReply[0]) {
      setFeedback({ correct: false, text: "Try again. Look for the reply that mentions both requested items." });
      return;
    }
    completeMission(mission.id);
    setFeedback(null);
    setStep("done");
  };

  const result = (
    <p role="status" className={feedback?.correct ? "good-text" : "retry-text"}>{feedback?.text}</p>
  );

  if (step === "done") {
    const exchange = [
      [mission.speaker, english, spanish],
      ["Apprentice", correctReply[1], correctReply[0]],
    ] as const;
    return (
      <>
        <h3 ref={heading} tabIndex={-1}>Mission complete</h3>
        <p>Review the exchange in either language.</p>
        {exchange.map(([role, en, es]) => (
          <div className="panel" key={role}>
            <strong>{role}</strong><p lang="en">{en}</p><p lang="es">{es}</p>
            <div className="row">
              <ListenButton text={en} language="en">Listen in English</ListenButton>
              <ListenButton text={es} language="es">Listen in Spanish</ListenButton>
            </div>
          </div>
        ))}
        <button type="button" onClick={onRestart}>Practice again</button>
      </>
    );
  }

  if (step === "reply") {
    return (
      <form onSubmit={checkReply}>
        <h3 ref={heading} tabIndex={-1}>2. Choose a reply</h3>
        <p lang="es">{spanish}</p>
        <fieldset>
          <legend>Choose the reply that matches the request.</legend>
          {replies.map(([es]) => (
            <label key={es} className="option"><input type="radio" name="reply" value={es} required /> <span lang="es">{es}</span></label>
          ))}
        </fieldset>
        {result}
        <button className="primary">Check reply</button>
      </form>
    );
  }

  return (
    <form onSubmit={checkItems}>
      <h3 ref={heading} tabIndex={-1}>1. Identify the items</h3>
      <p><strong>{mission.speaker}</strong> <span lang="es">{spanish}</span></p>
      <ListenButton text={spanish} language="es">Listen in Spanish</ListenButton>
      <details>
        <summary>Show English</summary>
        <p lang="en">{english}</p>
        <ListenButton text={english} language="en">Listen in English</ListenButton>
      </details>
      <fieldset disabled={feedback?.correct}>
        <legend>Select the two items mentioned.</legend>
        <div className="mission-items">
          {mission.items.map((item, index) => {
            const term = vocabulary.byId.get(item.term_id);
            return (
              <label key={item.term_id} className="mission-item">
                <span className="art">{term && <TermImage term={term} alt={item.description} />}</span>
                <span><input type="checkbox" name="item" value={item.term_id} /> Item {index + 1}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      {result}
      {feedback?.correct
        ? <button type="button" className="primary" autoFocus onClick={() => { setFeedback(null); setStep("reply"); }}>Choose a reply</button>
        : <button className="primary">Check choices</button>}
    </form>
  );
}

function MissionReview({ vocabulary }: { vocabulary: Vocabulary }) {
  const { state, removeMissionReview } = useLearner();
  const terms = state.mission_review.flatMap((id) => vocabulary.byId.get(id) ?? []);
  return (
    <section className="panel">
      <h3>Terms to review</h3>
      {terms.length === 0 ? <p className="muted">Missed terms will appear here.</p> : (
        <ul className="plain">
          {terms.map((term) => (
            <li key={term.id} className="row between">
              <span><strong>{term.en}</strong> · <span lang="es">{term.es}</span></span>
              <span className="row">
                <ListenButton text={term.es} language="es">Listen in Spanish</ListenButton>
                <button type="button" onClick={() => removeMissionReview(term.id)}>Mark {term.en.toLowerCase()} reviewed</button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
