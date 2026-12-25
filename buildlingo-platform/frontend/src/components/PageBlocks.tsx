import type { FormEvent } from "react";
import { useSite } from "../api/queries";
import type { PageBlock } from "../api/types";

const text = (block: PageBlock, key: string) => String(block.content[key] ?? "");

function ContactForm({ email }: { email: string }) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const body = `${fields.get("name")} <${fields.get("email")}>\n\n${fields.get("message")}`;
    window.location.href = `mailto:${email}?subject=${encodeURIComponent("BuildLingo contact")}&body=${encodeURIComponent(body)}`;
  };
  return (
    <form onSubmit={submit} className="stack">
      <label>Name <input name="name" required /></label>
      <label>Email <input name="email" type="email" required /></label>
      <label>Message <textarea name="message" rows={4} required /></label>
      <button className="primary">Open email draft</button>
    </form>
  );
}

export function BlockContent({ block }: { block: PageBlock }) {
  switch (block.type) {
    case "text": return <p className="prewrap">{text(block, "text")}</p>;
    case "heading": return <h2>{text(block, "text")}</h2>;
    case "image": return <img src={text(block, "url")} alt={text(block, "alt")} loading="lazy" />;
    case "gallery":
      return (
        <div className="gallery">
          {(block.content.urls as string[]).map((url, index) => (
            <img key={url} src={url} alt={`Gallery item ${index + 1}`} loading="lazy" />
          ))}
        </div>
      );
    case "video":
      return block.content.youtube_id ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${text(block, "youtube_id")}`} title="YouTube video"
          loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen
        />
      ) : (
        <video src={text(block, "url")} controls preload="metadata" />
      );
    case "button": return <a className="button primary" href={text(block, "url")}>{text(block, "label")}</a>;
    case "contact": return <ContactForm email={text(block, "email")} />;
    case "columns":
      return (
        <div className="gallery">
          <p className="prewrap">{text(block, "left")}</p>
          <p className="prewrap">{text(block, "right")}</p>
        </div>
      );
    case "divider": return <hr />;
  }
}

/** Sections an administrator has added to this page. */
export function PageBlocks({ page }: { page: string }) {
  const blocks = useSite().data?.blocks.filter((block) => block.page === page) ?? [];
  return blocks.map((block) => (
    <section key={block.id} className="block" style={block.background ? { background: block.background } : undefined}>
      <BlockContent block={block} />
    </section>
  ));
}
