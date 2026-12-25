import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useMeta, useSite } from "../api/queries";
import type { Language, Trade } from "../api/types";
import { htmlLang, translate } from "../i18n";
import { readText, writeText } from "../lib/storage";
import { useSession } from "./session";

const DISPLAY_KEY = "bl.ui.direction";
const PRACTICE_KEY = "bl.apprentice.practiceLanguage";

interface LanguageSettings {
  languages: Language[];
  /** Interface and primary card language. */
  display: string;
  /** Language being practiced against English; never "en". */
  practice: string;
  setDisplay: (code: string) => void;
  setPractice: (code: string) => void;
  t: (text: string) => string;
  tradeName: (trade: Trade) => string;
  nameOf: (code: string) => string;
  nativeNameOf: (code: string) => string;
  localeOf: (code: string) => string;
}

const LanguageContext = createContext<LanguageSettings | null>(null);
const NO_LANGUAGES: Language[] = [];

export function LanguageProvider({ children }: { children: ReactNode }) {
  const { user, updateProfile } = useSession();
  const languages = useMeta().data?.languages ?? NO_LANGUAGES;
  const overrides = useSite().data?.text_overrides;
  const [display, setDisplayState] = useState(() => user?.display_language ?? readText(DISPLAY_KEY) ?? "en");
  const [practice, setPracticeState] = useState(
    () => user?.practice_language ?? readText(PRACTICE_KEY) ?? "es",
  );

  // An account's saved languages win when someone signs in.
  const userId = user?.id;
  useEffect(() => {
    if (!user) return;
    setDisplayState(user.display_language);
    setPracticeState(user.practice_language);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only when the account changes
  }, [userId]);

  useEffect(() => {
    document.documentElement.lang = htmlLang(display);
  }, [display]);

  const save = useCallback(
    (changes: { display_language?: string; practice_language?: string }) => {
      if (changes.display_language) writeText(DISPLAY_KEY, changes.display_language);
      if (changes.practice_language) writeText(PRACTICE_KEY, changes.practice_language);
      // A failed sync is harmless: the choice already applies on this device.
      if (user) updateProfile(changes).catch(() => undefined);
    },
    [user, updateProfile],
  );

  const value = useMemo<LanguageSettings>(() => {
    const find = (code: string) => languages.find((language) => language.code === code);
    const setPractice = (code: string) => {
      setPracticeState(code);
      save({ practice_language: code });
    };
    return {
      languages,
      display,
      practice,
      setPractice,
      setDisplay: (code) => {
        setDisplayState(code);
        // As in the legacy app, choosing a display language also practices that language.
        if (code !== "en") setPracticeState(code);
        save({ display_language: code, ...(code === "en" ? {} : { practice_language: code }) });
      },
      t: (text) => translate(text, display, overrides),
      tradeName: (trade) => trade.labels[display] ?? trade.name,
      nameOf: (code) => find(code)?.name ?? code,
      nativeNameOf: (code) => find(code)?.native_name ?? code,
      localeOf: (code) => find(code)?.speech_locale ?? code,
    };
  }, [languages, display, practice, overrides, save]);

  return <LanguageContext value={value}>{children}</LanguageContext>;
}

export function useLanguage(): LanguageSettings {
  const settings = useContext(LanguageContext);
  if (!settings) throw new Error("useLanguage must be used inside LanguageProvider");
  return settings;
}
