/** Text-to-speech through the browser's own voices. */

const synthesis = () => ("speechSynthesis" in window ? window.speechSynthesis : null);

export const canSpeak = () => synthesis() !== null;

export function findVoice(locale: string): SpeechSynthesisVoice | null {
  const voices = synthesis()?.getVoices() ?? [];
  if (locale === "zh-CN") return voices.find((v) => /^(zh[-_](CN|Hans)|cmn)/i.test(v.lang)) ?? null;
  const base = locale.split("-")[0]!.toLowerCase();
  const lang = (voice: SpeechSynthesisVoice) => voice.lang.toLowerCase().replace("_", "-");
  return (
    voices.find((v) => lang(v) === locale.toLowerCase()) ??
    voices.find((v) => lang(v).startsWith(`${base}-`) || lang(v) === base) ??
    null
  );
}

// Browsers ship voices for these; for others, silence would be confusing, so explain instead.
const COMMON = new Set(["en", "es", "pt", "fr"]);

/** Speaks and returns null, or returns a message explaining why it can't. */
export function speak(text: string, locale: string, onEnd?: () => void): string | null {
  const engine = synthesis();
  if (!text.trim()) return "Translation not available for this language";
  if (!engine) return "Speech is unavailable in this browser";
  const voice = findVoice(locale);
  if (!voice && !COMMON.has(locale.split("-")[0]!)) {
    return `Install a ${locale} speech voice on this device to hear pronunciation.`;
  }
  engine.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = locale;
  utterance.rate = 0.88;
  if (voice) utterance.voice = voice;
  if (onEnd) {
    utterance.onend = onEnd;
    utterance.onerror = onEnd;
  }
  engine.speak(utterance);
  return null;
}

/** iPhones only allow speech that starts from a tap, so open the way for a translation that arrives later. */
export function prepareToSpeak() {
  const engine = synthesis();
  if (!engine || engine.speaking) return;
  const silence = new SpeechSynthesisUtterance(" ");
  silence.volume = 0;
  engine.speak(silence);
}

export const stopSpeaking = () => synthesis()?.cancel();
