/** Built-in browser translation and dictation APIs that TypeScript's DOM library does not cover. */
interface TranslatorInstance {
  translate(text: string): Promise<string>;
  destroy?(): void;
}
interface LanguageDetectorInstance {
  detect(text: string): Promise<{ detectedLanguage?: string; confidence: number }[]>;
  destroy?(): void;
}
interface RecognitionEvent extends Event {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: Event & { error: string }) => void) | null;
  onend: (() => void) | null;
  start(track?: MediaStreamTrack): void;
  stop(): void;
  abort(): void;
}
interface Window {
  Translator?: {
    availability(pair: { sourceLanguage: string; targetLanguage: string }): Promise<string>;
    create(options: {
      sourceLanguage: string;
      targetLanguage: string;
      monitor?: (monitor: EventTarget) => void;
    }): Promise<TranslatorInstance>;
  };
  LanguageDetector?: { create(): Promise<LanguageDetectorInstance> };
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
}
