import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import { createQueryClient } from "../api/queries";
import type { Meta, PracticeContent, Site, User, VocabularyTerm } from "../api/types";
import { App } from "../App";
import { LanguageProvider } from "../state/language";
import { LearnerProvider } from "../state/learner";
import { SessionProvider } from "../state/session";
import { ToastProvider } from "../state/toast";

export const student: User = {
  id: 7, email: "ana@example.com", first_name: "Ana", last_name: "Torres", role: "student",
  display_language: "en", practice_language: "es", date_joined: "2026-01-01T00:00:00Z",
};

export const vocabulary: VocabularyTerm[] = [
  [1, "Metal stud", "Montante metálico"], [2, "Track", "Canal"], [3, "Header", "Dintel"], [4, "Joist", "Vigueta"], [5, "Beam", "Viga"],
].map(([id, en, es]) => ({
  id: Number(id), en: String(en), es: String(es), word: String(es), alt: "", definition: `${en} definition`,
  local_definition: "", image_url: `/art/${id}.webp`, art_kind: "", notes: [], trades: ["framing"],
}));

const meta: Meta = {
  term_count: 5, usage_note_count: 0, regions: [],
  languages: [
    { code: "en", name: "English", native_name: "English", speech_locale: "en-US" },
    { code: "es", name: "Spanish", native_name: "Español", speech_locale: "es-US" },
  ],
  trades: [{ slug: "framing", name: "Framing", labels: { es: "Estructuras" } }],
  coverage: { en: { words: 5, definitions: 5 }, es: { words: 5, definitions: 5 } },
};
const site: Site = { registration_open: true, layout: {}, hidden_pages: [], text_overrides: {}, blocks: [] };
const practice: PracticeContent = {
  scenarios: [{ id: 1, kind: "jobsite", title: "Safety briefing", turns: [["Supervisor", "Stop the lift.", "Detén el izaje."]] }],
  missions: [{
    id: 1, title: "Metal studs", speaker: "Foreman", explanation: "Explained.", line: ["Bring studs and track.", "Trae montantes y canal."],
    items: [1, 2, 3, 4].map((term_id) => ({ term_id, description: `Item ${term_id}`, target: term_id < 3 })),
    replies: [["Correcta", "Right"], ["Incorrecta", "Wrong"]],
  }],
  lessons: [{ slug: "first-day", title: "First Day", kind: "Card", description: "Start here.", term_ids: [1, 2] }],
  interview_topics: [], mock_prompts: [],
};

export type Handler = (request: { path: string; method: string; body: unknown; query: URLSearchParams }) => unknown;

/** Renders the whole app against an in-memory API. Handlers override the defaults. */
export function renderApp(route: string, { user = null, handlers = {} }: { user?: User | null; handlers?: Record<string, Handler> } = {}) {
  const calls: { path: string; method: string; body: unknown }[] = [];
  const page = (results: unknown[]) => ({ count: results.length, page: 1, pages: 1, results });
  const defaults: Record<string, Handler> = {
    "GET auth/me/": () => ({ user }),
    "GET site/": () => site,
    "GET content/meta/": () => meta,
    "GET content/practice/": () => practice,
    "GET content/vocabulary/": () => vocabulary,
    "GET content/terms/": ({ query }) => page(vocabulary.map((term) => ({ ...term, word: query.get("lang") === "en" ? term.en : term.word, trade: "framing", is_usage_note: false, variants: [] }))),
    "GET progress/state/": () => ({ saved: [], missed: {}, mission_review: [], lessons: [], resume: null }),
  };
  vi.stubGlobal("fetch", async (input: string, init: RequestInit = {}) => {
    const url = new URL(input, "http://test");
    const path = url.pathname.replace("/api/v1/", "");
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ path, method, body });
    const handler = handlers[`${method} ${path}`] ?? defaults[`${method} ${path}`];
    if (!handler) return new Response(method === "GET" ? "{}" : null, { status: method === "GET" ? 404 : 204 });
    const result = handler({ path, method, body, query: url.searchParams });
    return result instanceof Response ? result : Response.json(result);
  });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={[route]}>
        <ToastProvider>
          <SessionProvider fallback="Loading…">
            <LanguageProvider><LearnerProvider><App /></LearnerProvider></LanguageProvider>
          </SessionProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { calls };
}
