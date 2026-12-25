import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError, api } from "../../api/client";
import { useSite } from "../../api/queries";
import type { BlockType, PageBlock, Site, SiteSettings } from "../../api/types";
import { BlockContent } from "../../components/PageBlocks";
import { Dialog, Field, FormError, Loaded, PageTitle, useSubmit } from "../../components/ui";
import { useLanguage } from "../../state/language";
import { useToast } from "../../state/toast";

const PAGES: Record<string, string> = {
  dictionary: "Dictionary", studio: "One trade. Many languages.", interpreter: "Live Interpreter", trade: "Trade Learning",
  flash: "Flashcards", quiz: "Practice Quizzes", missed: "Practice Missed Terms", instructor: "Instructor Mode",
  favorites: "Favorites", apprentice: "Start Here for Apprentices", languages: "Languages", help: "Help", resources: "Resources",
};
const LAYOUT = {
  columns: ["Desktop card columns", { "": "Automatic", "2": "2", "3": "3", "4": "4", "5": "5" }],
  spacing: ["Card spacing", { "": "Default", "8": "Compact", "16": "Standard", "24": "Spacious" }],
  width: ["Content width", { "": "Full width", "1100": "Narrow", "1440": "Wide" }],
  sidebar: ["Desktop sidebar position", { "": "Left", right: "Right" }],
} as const;

type FieldSpec = [name: string, label: string, kind: "text" | "url" | "email" | "area", optional?: true];
const BLOCKS: Record<BlockType, { label: string; fields: FieldSpec[] }> = {
  text: { label: "Text", fields: [["text", "Text", "area"]] },
  heading: { label: "Heading", fields: [["text", "Heading", "text"]] },
  image: { label: "Image", fields: [["url", "Image URL", "url"], ["alt", "Description for screen readers", "text", true]] },
  gallery: { label: "Gallery", fields: [["urls", "Image URLs, one per line", "area"]] },
  video: { label: "Video", fields: [["url", "YouTube or direct video URL", "url"]] },
  button: { label: "Button", fields: [["label", "Button label", "text"], ["url", "Link", "url"]] },
  contact: { label: "Contact form", fields: [["email", "Recipient email", "email"]] },
  columns: { label: "Columns", fields: [["left", "Left column", "area"], ["right", "Right column", "area"]] },
  divider: { label: "Divider", fields: [] },
};

function useRefreshSite() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ["site"] });
}

function Settings({ site }: { site: Site }) {
  const refresh = useRefreshSite();
  const toast = useToast();
  const form = useSubmit(async (values) => {
    const body: Partial<SiteSettings> = {
      registration_open: values.has("registration_open"),
      layout: Object.fromEntries(Object.keys(LAYOUT).map((key) => [key, String(values.get(key))])),
      hidden_pages: Object.keys(PAGES).filter((page) => page !== "dictionary" && !values.has(`page_${page}`)),
    };
    await api("admin/site/", { method: "PATCH", body });
    await refresh();
    toast("Settings saved for everyone.");
  });
  return (
    <form className="panel stack" onSubmit={form.onSubmit}>
      <h2>Settings</h2>
      <label className="option"><input type="checkbox" name="registration_open" defaultChecked={site.registration_open} /> Students can create their own accounts</label>
      <div className="split">
        {Object.entries(LAYOUT).map(([key, [label, options]]) => (
          <Field key={key} label={label}>{(props) => <select {...props} name={key} defaultValue={site.layout[key as keyof typeof LAYOUT] ?? ""}>{Object.entries(options).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select>}</Field>
        ))}
      </div>
      <fieldset>
        <legend>Pages shown in the menu</legend>
        <div className="options">{Object.entries(PAGES).filter(([page]) => page !== "dictionary" && page !== "resources").map(([page, label]) => <label key={page} className="option"><input type="checkbox" name={`page_${page}`} defaultChecked={!site.hidden_pages.includes(page)} /> {label}</label>)}</div>
      </fieldset>
      <FormError error={form.error} />
      <button className="primary" disabled={form.pending}>Save settings</button>
    </form>
  );
}

function TextOverrides({ site }: { site: Site }) {
  const { languages } = useLanguage();
  const refresh = useRefreshSite();
  const toast = useToast();
  const save = async (text_overrides: Site["text_overrides"], message: string) => {
    await api("admin/site/", { method: "PATCH", body: { text_overrides } });
    await refresh();
    toast(message);
  };
  const form = useSubmit(async (values, element) => {
    const language = String(values.get("language"));
    const source = String(values.get("source")).trim();
    const entries = { ...site.text_overrides[language], [source]: String(values.get("replacement")).trim() };
    await save({ ...site.text_overrides, [language]: entries }, "Text replaced.");
    element.reset();
  });
  const remove = (language: string, source: string) => {
    const { [source]: _, ...rest } = site.text_overrides[language]!;
    save({ ...site.text_overrides, [language]: rest }, "Original text restored.").catch((error: unknown) =>
      toast(error instanceof ApiError ? error.message : "Couldn’t save. Try again."));
  };
  const rows = Object.entries(site.text_overrides).flatMap(([language, entries]) => Object.entries(entries).map(([source, text]) => ({ language, source, text })));
  return (
    <form className="panel stack" onSubmit={form.onSubmit}>
      <h2>Menu and title text</h2>
      <p className="muted">Replace a menu label, page title, or filter label in one language. Enter the original English text exactly.</p>
      <div className="split">
        <Field label="Language">{(props) => <select {...props} name="language">{languages.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}</select>}</Field>
        <Field label="Original English text">{(props) => <><input {...props} name="source" list="known-text" required /><datalist id="known-text">{Object.values(PAGES).map((label) => <option key={label} value={label} />)}</datalist></>}</Field>
        <Field label="Replacement">{(props) => <input {...props} name="replacement" dir="auto" required />}</Field>
      </div>
      <FormError error={form.error} />
      <button className="primary" disabled={form.pending}>Replace text</button>
      {rows.length > 0 && <ul className="plain">{rows.map(({ language, source, text }) => <li key={language + source} className="row between"><span>{language.toUpperCase()}: “{source}” → “{text}”</span><button type="button" onClick={() => remove(language, source)}>Restore original</button></li>)}</ul>}
    </form>
  );
}

function BlockDialog({ page, type, block, onClose }: { page: string; type: BlockType; block?: PageBlock; onClose: () => void }) {
  const refresh = useRefreshSite();
  const { label, fields } = BLOCKS[type];
  const form = useSubmit(async (values) => {
    const content = Object.fromEntries(fields.map(([name]) => {
      const value = String(values.get(name) ?? "");
      return [name, name === "urls" ? value.split("\n").map((url) => url.trim()).filter(Boolean) : value];
    }));
    const body = { page, type, content, background: values.has("use_background") ? values.get("background") : "" };
    await api(block ? `admin/blocks/${block.id}/` : "admin/blocks/", { method: block ? "PATCH" : "POST", body });
    await refresh();
    onClose();
  });
  const initial = (name: string) => {
    const value = block?.content[name];
    return Array.isArray(value) ? value.join("\n") : String(value ?? "");
  };
  return (
    <Dialog title={`${block ? "Edit" : "Add"} ${label.toLowerCase()}`} onClose={onClose}>
      <form className="stack" onSubmit={form.onSubmit}>
        {fields.map(([name, text, kind, optional]) => (
          <Field key={name} label={text}>
            {(props) => kind === "area"
              ? <textarea {...props} name={name} rows={4} defaultValue={initial(name)} required={!optional} />
              : <input {...props} name={name} type={kind === "email" ? "email" : "text"} inputMode={kind === "url" ? "url" : undefined} defaultValue={initial(name)} required={!optional} />}
          </Field>
        ))}
        <div className="row">
          <label className="option"><input type="checkbox" name="use_background" defaultChecked={Boolean(block?.background)} /> Use a background color</label>
          <input type="color" name="background" aria-label="Background color" defaultValue={block?.background || "#203149"} />
        </div>
        {form.fields.content && <p className="error-text">{form.fields.content}</p>}
        <FormError error={form.error} />
        <button className="primary" disabled={form.pending}>Save section</button>
      </form>
    </Dialog>
  );
}

function Blocks({ site }: { site: Site }) {
  const refresh = useRefreshSite();
  const toast = useToast();
  const [page, setPage] = useState("dictionary");
  const [open, setOpen] = useState<{ type: BlockType; block?: PageBlock } | null>(null);
  const [deleted, setDeleted] = useState<PageBlock | null>(null);
  const blocks = site.blocks.filter((block) => block.page === page);
  const run = (action: () => Promise<unknown>) =>
    action().then(refresh).catch((error: unknown) => toast(error instanceof ApiError ? error.message : "Couldn’t save. Try again."));
  const create = ({ type, content, background }: PageBlock, target = page) =>
    api("admin/blocks/", { method: "POST", body: { page: target, type, content, background } });
  const move = (index: number, by: number) => {
    const ids = blocks.map((block) => block.id);
    [ids[index], ids[index + by]] = [ids[index + by]!, ids[index]!];
    return run(() => api("admin/blocks/reorder/", { method: "POST", body: ids }));
  };
  return (
    <section className="panel stack">
      <h2>Page sections</h2>
      <p className="muted">Sections appear below the page’s own content.</p>
      <label className="inline">Page<select value={page} onChange={(event) => setPage(event.target.value)}>{Object.entries(PAGES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <div className="row" role="group" aria-label="Add a section">{(Object.keys(BLOCKS) as BlockType[]).map((type) => <button key={type} type="button" onClick={() => setOpen({ type })}>+ {BLOCKS[type].label}</button>)}</div>
      {deleted && <p role="status">Section deleted. <button type="button" onClick={() => { run(() => create(deleted, deleted.page)); setDeleted(null); }}>Undo</button></p>}
      {blocks.length === 0 && <p className="muted">No added sections on this page.</p>}
      {blocks.map((block, index) => (
        <article key={block.id} className="block" style={block.background ? { background: block.background } : undefined}>
          <div className="row">
            <strong>{BLOCKS[block.type].label}</strong>
            <button type="button" onClick={() => setOpen({ type: block.type, block })}>Edit</button>
            <button type="button" disabled={index === 0} onClick={() => move(index, -1)}>Move up</button>
            <button type="button" disabled={index === blocks.length - 1} onClick={() => move(index, 1)}>Move down</button>
            <button type="button" onClick={() => run(() => create(block))}>Duplicate</button>
            <button type="button" onClick={() => run(async () => { await api(`admin/blocks/${block.id}/`, { method: "DELETE" }); setDeleted(block); })}>Delete</button>
          </div>
          <BlockContent block={block} />
        </article>
      ))}
      {open && <BlockDialog page={page} type={open.type} block={open.block} onClose={() => setOpen(null)} />}
    </section>
  );
}

export function SitePage() {
  const site = useSite();
  return (
    <>
      <PageTitle lead="Changes apply to everyone who uses BuildLingo.">Site and Layout</PageTitle>
      <Loaded query={site}>{(data) => <><Settings site={data} /><TextOverrides site={data} /><Blocks site={data} /></>}</Loaded>
    </>
  );
}
