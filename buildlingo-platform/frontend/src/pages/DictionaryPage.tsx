import { ArrowLeftRight, Search, X } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { useMeta, useTerms } from "../api/queries";
import { PageBlocks } from "../components/PageBlocks";
import { TermCard } from "../components/TermCard";
import { Empty, ErrorNote, Loaded, PageTitle, Pager } from "../components/ui";
import { useLanguage } from "../state/language";
import { useLearner } from "../state/learner";

const SLANG = new Set(["jobsite-slang", "jobsite-expressions"]);

export function DictionaryPage({ favorites = false }: { favorites?: boolean }) {
  const { t, tradeName, display, setDisplay, practice, languages, nativeNameOf } = useLanguage();
  const { state } = useLearner();
  const meta = useMeta();
  const [query, setQuery] = useState("");
  const [trade, setTrade] = useState("");
  const [type, setType] = useState("all");
  const [savedOnly, setSavedOnly] = useState(favorites);
  const [page, setPage] = useState(1);
  const search = useDeferredValue(query);
  const terms = useTerms({
    q: search, trade, type, page, lang: display,
    ...(savedOnly ? { ids: state.saved.join(",") } : {}),
  });

  /** Any filter change starts again at the first page. */
  const filter = <T,>(set: (value: T) => void) => (value: T) => { set(value); setPage(1); };

  // Removing the last favorite on a page can leave the page number past the end.
  if (terms.error && "status" in terms.error && terms.error.status === 404 && page > 1) setPage(1);

  const coverage = meta.data?.coverage[display];
  return (
    <>
      {favorites
        ? <PageTitle lead={state.saved.length ? undefined : "Tap the star on a dictionary card to save it here."}>Favorites</PageTitle>
        : <h1 className="sr-only">{t("Dictionary")}</h1>}
      <form className="search" role="search" onSubmit={(event) => event.preventDefault()}>
        <Search aria-hidden size={18} />
        <input
          type="search" value={query} onChange={(event) => filter(setQuery)(event.target.value)}
          aria-label="Search construction terms" placeholder="Search construction terms in any language…"
        />
        {query && (
          <button type="button" onClick={() => filter(setQuery)("")}><X aria-hidden size={16} /> {t("Clear")}</button>
        )}
      </form>
      <div className="toolbar">
        <button type="button" onClick={() => setDisplay(display === "en" ? practice : "en")}>
          <ArrowLeftRight aria-hidden size={16} /> {t("Swap languages")}
        </button>
        <select aria-label="Trade category" value={trade} onChange={(event) => filter(setTrade)(event.target.value)}>
          <option value="">{t("All trades")}</option>
          {meta.data?.trades.map((item) => <option key={item.slug} value={item.slug}>{tradeName(item)}</option>)}
        </select>
        <select aria-label="Language order" value={display} onChange={(event) => setDisplay(event.target.value)}>
          {languages.map(({ code }) => (
            <option key={code} value={code}>{nativeNameOf(code)} → {code === "en" ? "Español" : "English"}</option>
          ))}
        </select>
        <select aria-label="Vocabulary type" value={type} onChange={(event) => filter(setType)(event.target.value)}>
          <option value="all">{t("All vocabulary")}</option>
          <option value="alt">{t("Regional alternatives")}</option>
          <option value="jobsite">{t("Jobsite lingo")}</option>
          <option value="phrase">{t("Jobsite expressions")}</option>
          <option value="safety">{t("Safety vocabulary")}</option>
          <option value="regional">Regional Spanish · All regions</option>
          {meta.data?.regions.map((region) => (
            <option key={region.id} value={`regional-${region.id}`}>Regional Spanish · {region.name}</option>
          ))}
        </select>
        {!favorites && (
          <div className="row" role="group" aria-label="Show">
            <button type="button" aria-pressed={!savedOnly} className={savedOnly ? "" : "on"} onClick={() => filter(setSavedOnly)(false)}>{t("All terms")}</button>
            <button type="button" aria-pressed={savedOnly} className={savedOnly ? "on" : ""} onClick={() => filter(setSavedOnly)(true)}>{t("Saved only")} ({state.saved.length})</button>
          </div>
        )}
      </div>
      <div className="row between muted small">
        {coverage && <span>Vocabulary: {coverage.words}/{meta.data?.term_count} · Descriptions: {coverage.definitions}/{meta.data?.term_count}</span>}
        <span role="status">{terms.data && `${terms.data.count.toLocaleString()} matching terms`}</span>
      </div>
      {SLANG.has(trade) && (
        <p className="panel" role="note" lang={display === "es" ? "es" : "en"}>
          {display === "es"
            ? "La jerga varía por región. Confirma su significado con tu cuadrilla; usa términos formales para instrucciones críticas de seguridad."
            : "Jobsite slang is regional and informal. Verify meanings with your crew; use standard terminology for safety-critical instructions."}
        </p>
      )}
      {terms.error && terms.data ? <ErrorNote error={terms.error} onRetry={() => terms.refetch()} /> : null}
      <Loaded query={terms}>
        {(data) => data.count === 0
          ? <Empty>No matching terms in this view. Try another term or broaden the selected filters.</Empty>
          : (
            <>
              <div className="cards" aria-busy={terms.isPlaceholderData}>
                {data.results.map((term) => <TermCard key={term.id} term={term} type={type} />)}
              </div>
              <Pager page={data.page} pages={data.pages} onPage={setPage} />
            </>
          )}
      </Loaded>
      <PageBlocks page={favorites ? "favorites" : "dictionary"} />
    </>
  );
}
