import { useLanguage } from "../state/language";

export function PracticeLanguage({ value, onChange }: { value?: string; onChange?: (code: string) => void }) {
  const { languages, practice, setPractice } = useLanguage();
  return (
    <label className="inline">
      Practice language
      <select value={value ?? practice} onChange={(event) => (onChange ?? setPractice)(event.target.value)}>
        {languages.filter((language) => language.code !== "en").map((language) => (
          <option key={language.code} value={language.code}>{language.name} · {language.native_name}</option>
        ))}
      </select>
    </label>
  );
}
