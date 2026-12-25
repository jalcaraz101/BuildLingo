import { useQueryClient } from "@tanstack/react-query";
import { useDeferredValue, useState } from "react";
import { api } from "../../api/client";
import { useMeta, usePage, useResource } from "../../api/queries";
import type { EditableTerm, Term } from "../../api/types";
import { Dialog, Field, FormError, Loaded, PageTitle, Pager, useSubmit } from "../../components/ui";
import { useLanguage } from "../../state/language";
import { useToast } from "../../state/toast";

const PATH = "admin/terms/";

function CardEditor({ term, onChange }: { term: EditableTerm; onChange: (term: EditableTerm, message: string) => void }) {
  const { languages, nameOf } = useLanguage();
  const trades = useMeta().data?.trades ?? [];
  const [confirming, setConfirming] = useState(false);
  const url = `${PATH}${term.id}/`;
  const others = languages.filter(({ code }) => code !== "en" && code !== "es");
  const form = useSubmit(async (values) => {
    const byLanguage = (prefix: string) =>
      Object.fromEntries(languages.filter(({ code }) => code !== "en").map(({ code }) => [code, values.get(`${prefix}_${code}`)]));
    const body = { en: values.get("en"), alt: values.get("alt"), definition: values.get("definition"), trade: values.get("trade"), words: byLanguage("word"), definitions: byLanguage("definition") };
    onChange(await api(url, { method: "PATCH", body }), "Card saved.");
  });
  const image = useSubmit(async (values) => onChange(await api(`${url}image/`, { method: "PUT", body: values }), "Image replaced."));
  const restoreImage = useSubmit(async () => onChange(await api(`${url}image/`, { method: "DELETE" }), "Original image restored."));
  const reset = useSubmit(async () => { onChange(await api(`${url}reset/`, { method: "POST" }), "Card reset."); setConfirming(false); });
  return (
    <>
      <form className="panel stack" onSubmit={form.onSubmit}>
        <h2>{term.en} <small className="muted">Card {term.id}</small></h2>
        <div className="split">
          <Field label="English term" error={form.fields.en}>{(props) => <input {...props} name="en" defaultValue={term.en} maxLength={250} required />}</Field>
          <Field label="Spanish term" error={form.fields.words}>{(props) => <input {...props} name="word_es" lang="es" defaultValue={term.words.es} maxLength={250} required />}</Field>
          <Field label="Primary trade" error={form.fields.trade}>{(props) => <select {...props} name="trade" defaultValue={term.trade}>{trades.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select>}</Field>
          <Field label="Spanish alternatives" error={form.fields.alt} hint="Separate with semicolons.">{(props) => <input {...props} name="alt" lang="es" defaultValue={term.alt} maxLength={750} />}</Field>
        </div>
        <Field label="English definition" error={form.fields.definition}>{(props) => <textarea {...props} name="definition" rows={3} defaultValue={term.definition} maxLength={3500} required />}</Field>
        <Field label="Spanish definition" error={form.fields.definitions}>{(props) => <textarea {...props} name="definition_es" lang="es" rows={2} defaultValue={term.definitions.es} maxLength={3500} />}</Field>
        <details>
          <summary>Other languages</summary>
          {others.map(({ code }) => (
            <div className="split" key={code}>
              <Field label={`${nameOf(code)} term`}>{(props) => <input {...props} name={`word_${code}`} lang={code} dir="auto" defaultValue={term.words[code]} maxLength={250} />}</Field>
              <Field label={`${nameOf(code)} definition`}>{(props) => <textarea {...props} name={`definition_${code}`} lang={code} dir="auto" rows={2} defaultValue={term.definitions[code]} maxLength={3500} />}</Field>
            </div>
          ))}
        </details>
        <FormError error={form.error} />
        <div className="row"><button className="primary" disabled={form.pending}>Save card</button><button type="button" onClick={() => setConfirming(true)}>Reset this card</button></div>
      </form>
      <section className="panel">
        <h2>Artwork</h2>
        <div className="art large"><img src={term.image_url} alt={term.en} /></div>
        <form className="stack" onSubmit={image.onSubmit}>
          <Field label="Replacement image" error={image.fields.image} hint="PNG, JPEG, WebP, or GIF up to 5 MB.">{(props) => <input {...props} name="image" type="file" accept="image/png,image/jpeg,image/webp,image/gif" required />}</Field>
          <FormError error={image.error} />
          <button disabled={image.pending}>Upload image</button>
        </form>
        {term.has_custom_image && <form onSubmit={restoreImage.onSubmit}><FormError error={restoreImage.error} /><button disabled={restoreImage.pending}>Restore original image</button></form>}
      </section>
      {confirming && (
        <Dialog title="Reset this card?" onClose={() => setConfirming(false)}>
          <form onSubmit={reset.onSubmit}>
            <p>Every edit to this card’s text, trade, translations, and image returns to the original import.</p>
            <FormError error={reset.error} />
            <button className="danger" disabled={reset.pending}>Reset card</button>
          </form>
        </Dialog>
      )}
    </>
  );
}

function CardLoader({ id }: { id: number }) {
  const client = useQueryClient();
  const toast = useToast();
  const term = useResource<EditableTerm>(`${PATH}${id}/`);
  const [version, setVersion] = useState(0);
  const onChange = (next: EditableTerm, message: string) => {
    client.setQueryData([`${PATH}${id}/`], next);
    setVersion(version + 1);
    toast(message);
    for (const key of [PATH, "terms", "vocabulary", "glossary", "meta"]) client.invalidateQueries({ queryKey: [key] });
  };
  return <Loaded query={term}>{(data) => <CardEditor key={version} term={data} onChange={onChange} />}</Loaded>;
}

export function CardsPage() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number | null>(null);
  const terms = usePage<Pick<Term, "id" | "en" | "es">>(PATH, { q: useDeferredValue(search), page, page_size: 12 });
  return (
    <>
      <PageTitle
        lead="Edits appear for everyone within a minute."
        actions={<><a className="button" href="/api/v1/admin/export/vocabulary.csv">Vocabulary CSV</a><a className="button" href="/api/v1/admin/export/artwork.csv">Artwork inventory</a></>}
      >
        Cards and Translations
      </PageTitle>
      <section className="panel">
        <label className="inline">Find a card <input type="search" value={search} placeholder="Any language, or card ID" onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
        <Loaded query={terms}>
          {(data) => (
            <>
              {data.count === 0 && <p>No matching cards.</p>}
              <div className="options">{data.results.map((term) => <button type="button" key={term.id} className={term.id === selected ? "on" : ""} aria-pressed={term.id === selected} onClick={() => setSelected(term.id)}>{term.en} · <span lang="es">{term.es}</span></button>)}</div>
              <Pager page={data.page} pages={data.pages} onPage={setPage} />
            </>
          )}
        </Loaded>
      </section>
      {selected !== null && <CardLoader key={selected} id={selected} />}
    </>
  );
}
