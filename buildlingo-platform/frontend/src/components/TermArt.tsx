import { Maximize } from "lucide-react";
import { useState } from "react";
import type { CardTerm } from "../api/types";
import { useLanguage } from "../state/language";
import { Dialog } from "./ui";

export function TermImage({ term, alt }: { term: CardTerm; alt?: string }) {
  const { t } = useLanguage();
  if (!term.image_url) return <div className="art-missing">{t("Artwork not yet available")}</div>;
  return (
    <>
      <img src={term.image_url} alt={alt ?? term.en} loading="lazy" decoding="async" />
      {term.art_kind && <span className="art-kind">{term.art_kind}</span>}
    </>
  );
}

/** Illustration that opens a larger view with the translation and definition. */
export function TermArt({ term }: { term: CardTerm }) {
  const { display } = useLanguage();
  const [open, setOpen] = useState(false);
  const translation = term.word && term.word !== term.en ? term.word : term.es;
  return (
    <>
      <button type="button" className="art" aria-label={["View details for " + term.en, term.art_kind].filter(Boolean).join(". ")} onClick={() => setOpen(true)}>
        <TermImage term={term} />
        <Maximize aria-hidden size={16} className="zoom" />
      </button>
      {open && (
        <Dialog title={term.en} onClose={() => setOpen(false)}>
          <p className="translation" dir="auto">
            {translation}{translation === term.es && term.alt && ` · ${term.alt}`}
          </p>
          <div className="art large"><TermImage term={term} /></div>
          <p dir="auto">{display === "en" ? term.definition : term.local_definition || term.definition}</p>
          <small className="muted">Educational illustration or schematic, not an installation or safety instruction.</small>
        </Dialog>
      )}
    </>
  );
}
