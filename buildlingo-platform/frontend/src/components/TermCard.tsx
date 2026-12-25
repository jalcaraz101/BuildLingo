import { Star } from "lucide-react";
import type { JobsiteNote, Term } from "../api/types";
import { useMeta } from "../api/queries";
import { useLanguage } from "../state/language";
import { useLearner } from "../state/learner";
import { ListenButton } from "./ListenButton";
import { TermArt } from "./TermArt";

export function JobsiteNotes({ notes }: { notes: JobsiteNote[] }) {
  return notes.map((note) => (
    <details key={note.alias} className="note">
      <summary><strong>{note.alias}</strong> · {note.usage}</summary>
      <p lang="en">{note.en}</p>
      <p lang="es">{note.es}</p>
      {note.source_url && <a href={note.source_url} target="_blank" rel="noopener noreferrer">Terminology source</a>}
    </details>
  ));
}

export function TermCard({ term, type }: { term: Term; type: string }) {
  const { display, t, tradeName } = useLanguage();
  const { state, toggleSaved } = useLearner();
  const trade = useMeta().data?.trades.find((item) => item.slug === term.trade);
  const saved = state.saved.includes(term.id);
  const primary = term.word || term.en;
  const primaryLanguage = term.word ? display : "en";
  const [secondary, secondaryLanguage] = display === "en" ? [term.es, "es"] : [term.en, "en"];
  const variants = type.startsWith("regional")
    ? term.variants.filter((variant) => type === "regional" || type === `regional-${variant.region}`)
    : [];
  return (
    <article className="card">
      <div className="card-art">
        {trade && <span className="pill">{tradeName(trade)}</span>}
        <TermArt term={term} />
        <button
          type="button" className="star" aria-pressed={saved} aria-label={`${t("Save")} · ${primary}`}
          onClick={() => toggleSaved(term.id)}
        >
          <Star aria-hidden size={20} fill={saved ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="card-body">
        <h3 lang={primaryLanguage} dir="auto">{primary}</h3>
        {secondary !== primary && <p className="translation" lang={secondaryLanguage} dir="auto">{secondary}</p>}
        {term.alt && <p className="alternate">{t("Also")}: {term.alt}</p>}
        <p className="definition" dir="auto">{term.local_definition || term.definition}</p>
        <JobsiteNotes notes={term.notes} />
        {variants.length > 0 && (
          <ul className="note variants">
            {variants.map((variant) => (
              <li key={variant.locality + variant.text}>
                <strong lang="es">{variant.text}</strong> <small>{variant.locality}</small>
                <span className="row">
                  <ListenButton text={variant.text} language="es">{t("Listen")}</ListenButton>
                  <a href={variant.source_url} target="_blank" rel="noopener noreferrer">{t("Source")}</a>
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="row actions">
          <ListenButton text={primary} language={primaryLanguage} />
          {secondary !== primary && <ListenButton text={secondary} language={secondaryLanguage} />}
          {term.alt && <ListenButton text={term.alt} language="es">{t("Variants")}</ListenButton>}
        </div>
      </div>
    </article>
  );
}
