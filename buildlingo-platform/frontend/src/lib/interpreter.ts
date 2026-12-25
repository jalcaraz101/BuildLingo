import { ApiError, api } from "../api/client";
import type { Glossary } from "./glossary";

export class NeedsFallback extends Error {
  readonly source: string;
  constructor(message: string, source = "auto") {
    super(message);
    this.source = source;
  }
}

export interface Translation {
  text: string;
  source: string;
  target: string;
  /** How the result was produced, for the status line. */
  note: string;
}

const isBlockedUntilClick = (error: unknown) =>
  error instanceof DOMException && error.name === "NotAllowedError";

/**
 * Translates using, in order: an exact BuildLingo phrase, the browser's own translator if it is ready,
 * then BuildLingo's server, which phones rely on. Throws NeedsFallback when none can help.
 */
export class Interpreter {
  private detector: LanguageDetectorInstance | null = null;
  private translator: { pair: string; instance: TranslatorInstance } | null = null;
  private readonly glossary: Glossary;
  private readonly supported: string[];

  constructor(glossary: Glossary, supported: string[]) {
    this.glossary = glossary;
    this.supported = supported;
  }

  async detect(text: string): Promise<string> {
    const exact = this.glossary.detect(text);
    if (exact || !window.LanguageDetector) return exact;
    try {
      this.detector ??= await window.LanguageDetector.create();
      const [best, second] = await this.detector.detect(text);
      const base = best?.detectedLanguage?.split("-")[0];
      const code = base === "fil" ? "tl" : base;
      const confident = best && best.confidence >= 0.75 && best.confidence - (second?.confidence ?? 0) >= 0.15;
      return confident && code && this.supported.includes(code) ? code : "";
    } catch {
      return "";
    }
  }

  /** `hint` is the language the speaker was probably using, for when detection is unsure. */
  async translate(message: string, from: string, to: string, onStatus: (status: string) => void, hint = ""): Promise<Translation> {
    const source = from === "auto" ? await this.detect(message) : from;
    if (source === to) return { text: message, source, target: to, note: "Already in the target language." };
    const exact = source && this.glossary.translate(message, source, to);
    if (exact) return { text: exact, source, target: to, note: "BuildLingo dictionary match." };

    if (source && window.Translator && (await this.isReady(window.Translator, source, to))) {
      const text = await this.inBrowser(window.Translator, message, source, to, onStatus).catch(() => "");
      if (text.trim()) return { text, source, target: to, note: "Browser translation." };
    }
    onStatus("Translating…");
    let problem = "";
    try {
      const result = await api<{ text: string; source: string }>("content/translate/", {
        method: "POST", body: { text: message, source: source || "auto", target: to, ...(hint ? { hint } : {}) },
      });
      const note = result.source === to ? "Already in the target language." : "Automatic translation.";
      if (result.text.trim()) return { text: result.text, source: result.source, target: to, note };
    } catch (error) {
      if (!source && error instanceof ApiError && error.status === 400) {
        throw new NeedsFallback("Language unclear. Add more words or select From to translate this message.");
      }
      // Otherwise try the browser, which may first need to download a language.
      problem = error instanceof ApiError && error.status === 404 ? error.message : problem;
    }
    if (problem && (!source || !window.Translator)) throw new NeedsFallback(problem, source || "auto");
    if (!source) throw new NeedsFallback("Translation unavailable. Select From and try again.");
    if (!window.Translator) throw new NeedsFallback("BuildLingo can’t translate this message right now.", source);
    try {
      const text = await this.inBrowser(window.Translator, message, source, to, onStatus);
      if (text.trim()) return { text, source, target: to, note: "Browser translation." };
    } catch (error) {
      if (error instanceof NeedsFallback) throw error;
      throw new NeedsFallback(
        isBlockedUntilClick(error)
          ? "Tap Translate to enable the language pack."
          : "Translation unavailable. Try again or enter an exact glossary term.",
        source,
      );
    }
    throw new NeedsFallback("No translation was returned. Try again or enter an exact glossary term.", source);
  }

  private async isReady(api: NonNullable<Window["Translator"]>, source: string, to: string) {
    return (await api.availability({ sourceLanguage: source, targetLanguage: to }).catch(() => "")) === "available";
  }

  private async inBrowser(api: NonNullable<Window["Translator"]>, message: string, source: string, to: string, onStatus: (status: string) => void) {
    try {
      return await (await this.translatorFor(api, source, to, onStatus)).translate(message);
    } catch (error) {
      this.dropTranslator();
      throw error;
    }
  }

  private async translatorFor(api: NonNullable<Window["Translator"]>, source: string, to: string, onStatus: (status: string) => void) {
    const pair = `${source}-${to}`;
    if (this.translator?.pair === pair) return this.translator.instance;
    this.dropTranslator();
    const languages = { sourceLanguage: source, targetLanguage: to };
    const availability = await api.availability(languages);
    if (availability === "unavailable") {
      throw new NeedsFallback("This browser cannot translate this language pair.", source);
    }
    onStatus(availability === "available" ? "Preparing translation…" : "Preparing browser language pack…");
    const instance = await api.create({
      ...languages,
      monitor: (monitor) =>
        monitor.addEventListener("downloadprogress", (event) =>
          onStatus(`Downloading language pack: ${Math.round(100 * (event as ProgressEvent).loaded)}%`),
        ),
    });
    this.translator = { pair, instance };
    return instance;
  }

  private dropTranslator() {
    this.translator?.instance.destroy?.();
    this.translator = null;
  }

  destroy() {
    this.dropTranslator();
    this.detector?.destroy?.();
    this.detector = null;
  }
}

export const GOOGLE_LIMIT = 5000;

export function googleTranslateUrl(text: string, from: string, to: string): string {
  const code = (language: string) => (language === "zh" ? "zh-CN" : language);
  const url = new URL("https://translate.google.com/");
  url.searchParams.set("sl", code(from));
  url.searchParams.set("tl", code(to));
  url.searchParams.set("op", "translate");
  if (text.trim() && text.length <= GOOGLE_LIMIT) url.searchParams.set("text", text);
  return url.href;
}

export function isMobileDevice(): boolean {
  const agent = navigator.userAgent;
  const iPad = /Macintosh/i.test(agent) && navigator.maxTouchPoints > 1;
  return iPad || /iPhone|iPad|iPod|Android/i.test(agent);
}

const KEYBOARD_HINT = "Use your device’s keyboard microphone, or type your message.";

/** Why Speak can't work here. Browsers switch off the microphone on addresses that aren't secure. */
export function dictationUnavailable(): string {
  return window.isSecureContext === false
    ? `The microphone needs a secure address that starts with https://. ${KEYBOARD_HINT}`
    : `This browser does not support dictation. ${KEYBOARD_HINT}`;
}

/** Chrome 135 and later can dictate from a microphone opened with echo and noise reduction. */
export function canShareMicrophone(): boolean {
  const version = Number(/(?:Chrome|Chromium)\/(\d+)/.exec(navigator.userAgent)?.[1] ?? 0);
  return !isMobileDevice() && version >= 135 && Boolean(navigator.mediaDevices?.getUserMedia);
}

export async function openMicrophone(): Promise<MediaStreamTrack> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: { ideal: true }, noiseSuppression: { ideal: true }, autoGainControl: { ideal: true } },
  });
  const track = stream.getAudioTracks()[0];
  if (!track) throw new Error("Missing audio track");
  return track;
}

export const DICTATION_ERRORS: Record<string, string> = {
  "not-allowed": "Microphone access was denied. Check microphone permissions in your browser and device settings.",
  "service-not-allowed": "The browser’s speech service is unavailable.",
  "audio-capture": "No microphone input. Check your headset or select another input in device settings.",
  "no-speech": "No speech was detected. Tap Speak to try again, or use keyboard dictation.",
  network: "Speech recognition lost its connection. Reconnect and tap Speak.",
  "language-not-supported": "Dictation is unavailable for this language on this device.",
};
