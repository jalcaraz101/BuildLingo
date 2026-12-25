import { describe, expect, it, vi } from "vitest";
import { withQuery } from "../api/client";
import { translate } from "../i18n";
import { clearGuestState, guestImport, readGuestState, writeGuestState } from "../state/guest";
import { vocabulary } from "../test/render";
import { Glossary } from "./glossary";
import { googleTranslateUrl, Interpreter, NeedsFallback } from "./interpreter";
import { buildChoiceQuestions, buildChoices } from "./quiz";
import { searchNorm } from "./text";

describe("searchNorm", () => {
  it.each([["  Cinta  MÉTRICA", " cinta metrica"], ["don’t — ok", "don't - ok"], ["Łata đo", "lata do"]])(
    "matches the backend for %s", (raw, expected) => expect(searchNorm(raw)).toBe(expected),
  );
});

describe("quiz choices", () => {
  it("includes the answer once with three distinct distractors", () => {
    const choices = buildChoices(vocabulary[0]!, vocabulary);
    expect(choices).toContain("Montante metálico");
    expect(new Set(choices).size).toBe(4);
  });
  it("never prints a distractor that is also a valid answer", () => {
    const synonym = { ...vocabulary[1]!, id: 9, en: "Runner", word: "Poste", es: "Poste" };
    const stud = { ...vocabulary[0]!, alt: "Poste; Barrote" };
    for (let i = 0; i < 20; i++) {
      const [question] = buildChoiceQuestions([stud], [stud, synonym, ...vocabulary.slice(1)], "framing");
      expect(question!.options).toContain(stud.word);
      expect(question!.options).not.toContain("Poste");
    }
  });
});

const glossary = new Glossary([
  { en: ["Track"], es: ["Canal", "Riel"] },
  { en: ["Channel"], es: ["Canal"] },
  { en: ["Hammer"], es: ["Martillo"], pt: ["Martelo"] },
]);

describe("Glossary", () => {
  it("ignores case and punctuation", () => expect(glossary.translate("¡MARTILLO!", "es", "en")).toBe("Hammer"));
  it("refuses ambiguous phrases", () => expect(glossary.translate("Canal", "es", "en")).toBe(""));
  it("matches alternatives", () => expect(glossary.translate("riel", "es", "en")).toBe("Track"));
  it("detects a language only when it is certain", () => {
    expect(glossary.detect("martelo")).toBe("pt");
    expect(glossary.detect("unknown words")).toBe("");
  });
});

describe("Interpreter", () => {
  const status = vi.fn();
  it("prefers the dictionary", async () => {
    const result = await new Interpreter(glossary, ["en", "es", "pt"]).translate("martillo", "auto", "en", status);
    expect(result).toMatchObject({ text: "Hammer", source: "es" });
  });
  it("offers a fallback when the browser cannot translate", async () => {
    const attempt = new Interpreter(glossary, ["en", "es"]).translate("Where is the lift?", "en", "es", status);
    await expect(attempt).rejects.toBeInstanceOf(NeedsFallback);
  });
  it("uses the browser translator for free-form text", async () => {
    vi.stubGlobal("Translator", { availability: async () => "available", create: async () => ({ translate: async () => "¿Dónde?" }) });
    const result = await new Interpreter(glossary, ["en", "es"]).translate("Where?", "en", "es", status);
    expect(result).toMatchObject({ text: "¿Dónde?", note: "Browser translation." });
  });
  it("leaves long messages out of the Google link", () => {
    expect(googleTranslateUrl("hola", "es", "zh")).toContain("tl=zh-CN");
    expect(googleTranslateUrl("a".repeat(5001), "es", "en")).not.toContain("text=");
  });
});

describe("guest progress", () => {
  it("reads data saved by the legacy app", () => {
    localStorage.setItem("buildlingoSaved", "[1,2]");
    localStorage.setItem("bl.quiz.missed.ko", "[3]");
    localStorage.setItem("bl.apprentice.completed.es.tools", "4 of 5");
    const state = readGuestState();
    expect(state.saved).toEqual([1, 2]);
    expect(state.missed).toEqual({ ko: [3] });
    expect(state.lessons[0]).toMatchObject({ lesson: "tools", language: "es", last_score: 4, last_total: 5 });
    expect(guestImport().count).toBe(3);
  });
  it("survives corrupted storage", () => {
    localStorage.setItem("buildlingoSaved", "{not json");
    expect(readGuestState().saved).toEqual([]);
  });
  it("round-trips and clears", () => {
    writeGuestState({ saved: [5], missed: { es: [1] }, mission_review: [2], lessons: [], resume: { view: "missed", language: "es" } });
    expect(readGuestState()).toMatchObject({ saved: [5], missed: { es: [1] }, resume: { view: "missed" } });
    clearGuestState();
    expect(guestImport().count).toBe(0);
  });
});

it("translates with overrides, then built-in strings, then English", () => {
  expect(translate("Dictionary", "es")).toBe("Diccionario");
  expect(translate("Dictionary", "es", { es: { Dictionary: "Glosario" } })).toBe("Glosario");
  expect(translate("Brand new text", "es")).toBe("Brand new text");
});

it("keeps empty query values but drops missing ones", () => {
  expect(withQuery("x/", { ids: "", trade: undefined, page: 2 })).toBe("x/?ids=&page=2");
});
