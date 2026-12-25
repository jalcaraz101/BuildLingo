export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function toDataUrl(src: string): Promise<string> {
  const blob = await (await fetch(src)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

const HANDOUT_CSS = `
body{font:11pt/1.5 system-ui,sans-serif;max-width:800px;margin:1rem auto;padding:0 1rem;color:#111}
li{break-inside:avoid}
.pack-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.pack-card{break-inside:avoid;border:1px solid #888;border-radius:6px;padding:10px;overflow-wrap:anywhere}
.pack-card img{display:block;width:100%;height:110px;object-fit:contain}
.pack-card h3,.pack-card p{margin:6px 0}
.pack-dialogue span{display:block}
.pack-dialogue li{margin-bottom:8px}
h2,h3{break-after:avoid}
@media print{button{display:none}body{max-width:none;margin:0;padding:0}.answer-key{break-before:page}}
`;

/** Saves rendered handout markup as one self-contained file that prints offline. */
export async function downloadHandout(source: HTMLElement, title: string, filename: string) {
  const copy = source.cloneNode(true) as HTMLElement;
  await Promise.all(
    [...copy.querySelectorAll("img")].map(async (image) => {
      image.src = await toDataUrl(image.src).catch(() => image.src);
      image.removeAttribute("loading");
    }),
  );
  const page = document.implementation.createHTMLDocument(title);
  page.documentElement.lang = "en";
  const style = page.createElement("style");
  style.textContent = HANDOUT_CSS;
  const charset = page.createElement("meta");
  charset.setAttribute("charset", "utf-8");
  page.head.prepend(charset);
  page.head.append(style);
  const button = page.createElement("button");
  button.setAttribute("onclick", "window.print()");
  button.textContent = "Print";
  page.body.append(button, page.importNode(copy, true));
  const html = `<!doctype html>${page.documentElement.outerHTML}`;
  downloadBlob(new Blob([html], { type: "text/html;charset=utf-8" }), filename);
}
