import { Volume2 } from "lucide-react";
import type { ReactNode } from "react";
import { speak } from "../lib/speech";
import { useLanguage } from "../state/language";
import { useToast } from "../state/toast";

export function ListenButton({ text, language, children }: { text: string; language: string; children?: ReactNode }) {
  const { localeOf, t } = useLanguage();
  const toast = useToast();
  return (
    <button
      type="button"
      aria-label={children ? undefined : `${language.toUpperCase()} · ${t("Listen")}: ${text}`}
      onClick={() => {
        const problem = speak(text, localeOf(language));
        if (problem) toast(problem);
      }}
    >
      <Volume2 aria-hidden size={15} /> {children ?? language.toUpperCase()}
    </button>
  );
}
