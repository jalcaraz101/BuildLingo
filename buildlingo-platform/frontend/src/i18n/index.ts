import legacyStrings from "./legacy-strings.json";

const strings: Record<string, Record<string, string>> = legacyStrings;

/** English text is the key, as in the legacy app. Anything untranslated falls back to English. */
export function translate(
  text: string,
  language: string,
  overrides: Record<string, Record<string, string>> = {},
): string {
  return overrides[language]?.[text] ?? strings[language]?.[text] ?? overrides.en?.[text] ?? text;
}

export const htmlLang = (code: string) => ({ pt: "pt-BR", zh: "zh-Hans" })[code] ?? code;
