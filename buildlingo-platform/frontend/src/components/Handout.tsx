import { type ReactNode, type RefObject, useEffect } from "react";
import { createPortal } from "react-dom";

/** Mirrors handout content into a print-only container outside the app shell. */
export function PrintArea({ children }: { children: ReactNode }) {
  const root = document.getElementById("print-root");
  useEffect(() => {
    document.body.classList.add("has-handout");
    return () => document.body.classList.remove("has-handout");
  }, []);
  return root && createPortal(children, root);
}

/** Waits for lazy images so they are not blank on paper. */
export async function printHandout(source: RefObject<HTMLElement | null>) {
  const images = [...(source.current?.querySelectorAll("img") ?? [])];
  for (const image of images) image.loading = "eager";
  await Promise.allSettled(images.map((image) => image.decode()));
  window.print();
}
