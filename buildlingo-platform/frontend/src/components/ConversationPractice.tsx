import { useState } from "react";
import type { Bilingual, Scenario } from "../api/types";
import { ListenButton } from "./ListenButton";

export function BilingualLine({ line: [english, spanish] }: { line: Bilingual }) {
  return (
    <>
      <p lang="en">{english}</p>
      <details><summary>Reveal Spanish</summary><p lang="es">{spanish}</p></details>
      <div className="row">
        <ListenButton text={english} language="en">Listen in English</ListenButton>
        <ListenButton text={spanish} language="es">Listen in Spanish</ListenButton>
      </div>
    </>
  );
}

export function ConversationPractice({ title, instructions, scenarios }: {
  title: string; instructions: string; scenarios: Scenario[];
}) {
  const [selected, setSelected] = useState(scenarios[0]!.id);
  const scenario = scenarios.find((item) => item.id === selected) ?? scenarios[0]!;
  return (
    <>
      <h2>{title}</h2>
      <p>{instructions}</p>
      <label className="inline">Scenario
        <select value={scenario.id} onChange={(event) => setSelected(Number(event.target.value))}>
          {scenarios.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </label>
      {scenario.turns.map(([role, english, spanish], index) => (
        <div className="panel" key={`${scenario.id}-${index}`}>
          <strong>{role}</strong>
          <BilingualLine line={[english, spanish]} />
        </div>
      ))}
    </>
  );
}
