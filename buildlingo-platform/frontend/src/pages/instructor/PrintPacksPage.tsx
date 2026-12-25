import { useDeferredValue, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMeta, usePracticeContent, useVocabulary, type Vocabulary } from "../../api/queries";
import type { PracticeContent } from "../../api/types";
import { PrintArea, printHandout } from "../../components/Handout";
import { Loaded, PageTitle } from "../../components/ui";
import { downloadHandout } from "../../lib/files";
import { searchNorm } from "../../lib/text";

const PAGE = 20;
const DEFAULT_TITLE = "BuildLingo Jobsite Practice";

function toggled(set: ReadonlySet<number>, id: number): ReadonlySet<number> {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
}

function PackBuilder({ vocabulary, content }: { vocabulary: Vocabulary; content: PracticeContent }) {
  const trades = useMeta().data?.trades ?? [];
  const sheet = useRef<HTMLElement>(null);
  const [title, setTitle] = useState(DEFAULT_TITLE);
  const [search, setSearch] = useState("");
  const [trade, setTrade] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [cards, setCards] = useState<ReadonlySet<number>>(new Set());
  const [scenes, setScenes] = useState<ReadonlySet<number>>(new Set());
  const query = searchNorm(useDeferredValue(search).trim());
  const matches = vocabulary.terms.filter(
    (term) => (!trade || term.trades.includes(trade)) && [term.en, term.es, term.alt].some((word) => searchNorm(word).includes(query)),
  );
  const chosenCards = vocabulary.terms.filter((term) => cards.has(term.id));
  const chosenScenes = content.scenarios.filter((scene) => scenes.has(scene.id));
  const heading = title.trim() || DEFAULT_TITLE;
  const empty = !chosenCards.length && !chosenScenes.length;

  const handout = (
    <>
      <h1>{heading}</h1>
      <p>BuildLingo CITF · English / Español</p>
      {chosenCards.length > 0 && (
        <>
          <h2>Vocabulary / Vocabulario</h2>
          <div className="pack-cards">
            {chosenCards.map((term) => (
              <div className="pack-card" key={term.id}>
                {term.image_url && <img src={term.image_url} alt={term.en} />}
                <h3 lang="en">{term.en}</h3><p lang="es">{term.es}</p>
              </div>
            ))}
          </div>
        </>
      )}
      {chosenScenes.length > 0 && <h2>Conversations / Conversaciones</h2>}
      {chosenScenes.map((scene) => (
        <section className="pack-dialogue" key={scene.id}>
          <h3>{scene.title}</h3>
          <ol>{scene.turns.map(([role, en, es]) => <li key={en}><strong>{role}</strong><span lang="en">{en}</span><span lang="es">{es}</span></li>)}</ol>
        </section>
      ))}
    </>
  );
  return (
    <section className="panel">
      <label className="stack">Handout title <input value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} /></label>
      <fieldset>
        <legend>Vocabulary cards</legend>
        <div className="toolbar">
          <label className="inline">Search <input type="search" value={search} placeholder="English or Spanish term" onChange={(event) => { setSearch(event.target.value); setShown(PAGE); }} /></label>
          <label className="inline">Trade<select value={trade} onChange={(event) => { setTrade(event.target.value); setShown(PAGE); }}><option value="">All trades</option>{trades.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
        </div>
        <div className="options">
          {matches.slice(0, shown).map((term) => <label key={term.id} className="option"><input type="checkbox" checked={cards.has(term.id)} onChange={() => setCards(toggled(cards, term.id))} /> <span>{term.en} · <span lang="es">{term.es}</span></span></label>)}
        </div>
        {!matches.length && <p>No matching cards.</p>}
        {shown < matches.length && <button type="button" onClick={() => setShown(shown + PAGE)}>Show more cards</button>}
      </fieldset>
      <fieldset>
        <legend>Conversations</legend>
        <div className="options">
          {content.scenarios.map((scene) => <label key={scene.id} className="option"><input type="checkbox" checked={scenes.has(scene.id)} onChange={() => setScenes(toggled(scenes, scene.id))} /> {scene.title}</label>)}
        </div>
      </fieldset>
      <p role="status">Cards selected: {cards.size} · Conversations selected: {scenes.size}</p>
      <div className="row">
        {chosenCards.map((term) => <button type="button" key={term.id} aria-label={`Remove ${term.en}`} onClick={() => setCards(toggled(cards, term.id))}>{term.en} ×</button>)}
        {chosenScenes.map((scene) => <button type="button" key={scene.id} aria-label={`Remove ${scene.title}`} onClick={() => setScenes(toggled(scenes, scene.id))}>{scene.title} ×</button>)}
      </div>
      <div className="row">
        <button type="button" className="primary" disabled={empty} onClick={() => printHandout(sheet)}>Print handout</button>
        <button type="button" disabled={empty} onClick={() => sheet.current && downloadHandout(sheet.current, heading, "BuildLingo_Print_Pack.html")}>Download printable file</button>
      </div>
      {!empty && <><h2>Preview</h2><article className="sheet" ref={sheet}>{handout}</article><PrintArea>{handout}</PrintArea></>}
    </section>
  );
}

export function PrintPacksPage() {
  const vocabulary = useVocabulary("es");
  const content = usePracticeContent();
  return (
    <>
      <PageTitle lead="Choose vocabulary cards and conversations for an illustrated English–Spanish handout." actions={<Link className="button" to="/handouts">Back to Instructor Mode</Link>}>Instructor Print Packs</PageTitle>
      <Loaded query={vocabulary}>{(words) => <Loaded query={content}>{(practice) => <PackBuilder vocabulary={words} content={practice} />}</Loaded>}</Loaded>
    </>
  );
}
