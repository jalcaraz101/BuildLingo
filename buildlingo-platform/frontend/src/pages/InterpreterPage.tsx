import { useQuery } from "@tanstack/react-query";
import { ArrowLeftRight, Mic, Square } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api/client";
import { ListenButton } from "../components/ListenButton";
import { PageBlocks } from "../components/PageBlocks";
import { Loaded, PageTitle } from "../components/ui";
import { Glossary, type GlossaryEntry } from "../lib/glossary";
import {
  canShareMicrophone, DICTATION_ERRORS, dictationUnavailable, GOOGLE_LIMIT, googleTranslateUrl, Interpreter, isMobileDevice,
  NeedsFallback, openMicrophone, type Translation,
} from "../lib/interpreter";
import { prepareToSpeak, speak, stopSpeaking } from "../lib/speech";
import { readJson, writeText } from "../lib/storage";
import { useLanguage } from "../state/language";

const PREFERENCES = "buildlingo.interpreter.preferences";
interface Preferences { from?: string; to?: string; resume?: boolean }
const isPreferences = (value: unknown): value is Preferences => typeof value === "object" && value !== null;
const remember = (values: Preferences) =>
  writeText(PREFERENCES, JSON.stringify({ ...readJson(PREFERENCES, isPreferences, {}), ...values }));

export function InterpreterPage() {
  const glossary = useQuery({
    queryKey: ["glossary"],
    queryFn: () => api<GlossaryEntry[]>("content/glossary/"),
    staleTime: Number.POSITIVE_INFINITY,
    select: useCallback((entries: GlossaryEntry[]) => new Glossary(entries), []),
  });
  return (
    <>
      <PageTitle>Live Interpreter</PageTitle>
      <section className="panel"><Loaded query={glossary}>{(data) => <InterpreterTool glossary={data} />}</Loaded></section>
      <PageBlocks page="interpreter" />
    </>
  );
}

function InterpreterTool({ glossary }: { glossary: Glossary }) {
  const { languages, display, localeOf, nameOf, nativeNameOf } = useLanguage();
  const codes = useMemo(() => languages.map(({ code }) => code), [languages]);
  const [mobile] = useState(isMobileDevice);
  const [saved] = useState(() => readJson(PREFERENCES, isPreferences, {}));
  const [from, setFrom] = useState(() => (saved.from && codes.includes(saved.from) ? saved.from : "auto"));
  const [to, setTo] = useState(() =>
    saved.to && codes.includes(saved.to) ? saved.to : display === "en" ? "es" : display,
  );
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<Translation | null>(null);
  const [detected, setDetected] = useState("");
  const [status, setStatus] = useState(mobile ? "Tap Speak or type a message." : "Ready.");
  const [offerGoogle, setOfferGoogle] = useState(false);
  const [listening, setListening] = useState(false);

  const recognition = useRef<Recognition | null>(null);
  /** Increases whenever pending work becomes stale: new input, new languages, stop, or leaving. */
  const revision = useRef(0);
  const conversing = useRef(false);
  const microphone = useRef<MediaStreamTrack | null>(null);
  const shareMicrophone = useRef(canShareMicrophone());
  // Callbacks from the speech service outlive renders, so they read the current choices from here.
  const choices = useRef({ from, to, detected });
  choices.current = { from, to, detected };
  const interpreter = useMemo(() => new Interpreter(glossary, codes), [glossary, codes]);
  const Dictation = window.SpeechRecognition ?? window.webkitSpeechRecognition;

  const stop = useCallback(() => {
    revision.current++;
    conversing.current = false;
    recognition.current?.abort();
    recognition.current = null;
    microphone.current?.stop();
    microphone.current = null;
    stopSpeaking();
    setListening(false);
  }, []);

  useEffect(() => {
    // Never keep a microphone open in a background tab.
    const onVisibility = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
      interpreter.destroy();
    };
  }, [stop, interpreter]);

  const output = useRef<HTMLElement>(null);
  /** Set when a tap or speech asked for the translation; typing shouldn't move the page. */
  const reveal = useRef(false);
  useEffect(() => {
    if (!result || !reveal.current) return;
    reveal.current = false;
    // Closing the on-screen keyboard makes room for the translation.
    if (document.activeElement instanceof HTMLTextAreaElement) document.activeElement.blur();
    output.current?.scrollIntoView({ block: "center" });
  }, [result]);
  const interpret = useCallback(async (text: string, hint = ""): Promise<Translation | null> => {
    const token = ++revision.current;
    const current = () => token === revision.current;
    setResult(null);
    setOfferGoogle(false);
    if (!text.trim()) { setStatus("Speak or type a message first."); return null; }
    try {
      const translation = await interpreter.translate(text.trim(), choices.current.from, choices.current.to, (note) => {
        if (current()) setStatus(note);
      }, hint);
      if (!current()) return null;
      setResult(translation);
      setDetected(translation.source);
      const prefix = choices.current.from === "auto" ? `Detected ${nameOf(translation.source)}. ` : "";
      setStatus(prefix + translation.note);
      return translation;
    } catch (error) {
      if (!current()) return null;
      if (error instanceof NeedsFallback && error.source !== "auto") setDetected(error.source);
      setStatus(error instanceof NeedsFallback ? error.message : "Translation unavailable. Try again.");
      setOfferGoogle(true);
      return null;
    }
  }, [interpreter, nameOf]);

  // Translate shortly after typing stops.
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const edit = (text: string) => {
    stop();
    clearTimeout(timer.current);
    reveal.current = false;
    setMessage(text);
    setResult(null);
    setOfferGoogle(false);
    if (text.trim()) timer.current = setTimeout(() => interpret(text), 650);
  };

  const changeLanguages = (nextFrom: string, nextTo: string) => {
    stop();
    clearTimeout(timer.current);
    choices.current = { ...choices.current, from: nextFrom, to: nextTo };
    setFrom(nextFrom);
    setTo(nextTo);
    remember({ from: nextFrom, to: nextTo });
    if (message.trim()) interpret(message);
  };

  /** Reads a translation aloud and shows why if the device can't. */
  const say = (translation: Translation, onEnd?: () => void) => {
    const problem = speak(translation.text, localeOf(translation.target), onEnd);
    if (problem) setStatus(problem);
    return problem;
  };

  const translateNow = async () => {
    stop();
    clearTimeout(timer.current);
    prepareToSpeak();
    reveal.current = true;
    const translation = await interpret(message);
    if (translation) say(translation);
  };

  const listen = () => {
    if (!Dictation) return;
    const { from: source, detected: last } = choices.current;
    const session = new Dictation();
    recognition.current = session;
    session.lang = source !== "auto" ? localeOf(source) : last ? localeOf(last) : navigator.language || "en-US";
    session.interimResults = true;
    let final = "";
    let transcript = "";
    session.onresult = (event) => {
      const results = Array.from(event.results);
      const join = (rows: typeof results) => rows.map((row) => row[0]!.transcript).join(" ").trim();
      transcript = join(results);
      final = join(results.filter((row) => row.isFinal));
      setMessage(transcript);
    };
    session.onerror = (event) => {
      if (recognition.current !== session || (event.error === "no-speech" && !mobile)) return;
      stop();
      if (event.error === "not-allowed") remember({ resume: false });
      setStatus(DICTATION_ERRORS[event.error] ?? "Listening interrupted. Tap Speak to retry.");
    };
    session.onend = async () => {
      if (recognition.current !== session) return;
      recognition.current = null;
      // Don't let the microphone hear the translation being read aloud.
      if (microphone.current) microphone.current.enabled = false;
      const heard = final || (mobile ? transcript : "");
      if (!heard) {
        // Desktop conversation mode waits through silence until the speaker presses Stop.
        if (conversing.current) setTimeout(() => { if (conversing.current && !recognition.current) listen(); }, 350);
        else setListening(false);
        return;
      }
      setMessage(heard);
      reveal.current = true;
      const translation = await interpret(heard, codes.find((code) => localeOf(code).split("-")[0] === session.lang.split("-")[0]));
      if (!conversing.current) {
        setListening(false);
        if (translation) say(translation);
        return;
      }
      if (!translation) {
        const token = revision.current;
        stop();
        revision.current = token;
        return;
      }
      const token = revision.current;
      const nextTurn = () => {
        if (!conversing.current || token !== revision.current) return;
        if (translation.source !== translation.target) {
          choices.current = { ...choices.current, from: translation.target, to: translation.source };
          setFrom(translation.target);
          setTo(translation.source);
        }
        listen();
      };
      if (say(translation, nextTurn) !== null) nextTurn();
    };
    try {
      if (microphone.current) {
        microphone.current.enabled = true;
        session.start(microphone.current);
      } else session.start();
      setStatus("Listening…");
    } catch (error) {
      const unsupported = error instanceof TypeError || (error instanceof DOMException && error.name === "NotSupportedError");
      if (microphone.current && unsupported) {
        microphone.current.stop();
        microphone.current = null;
        shareMicrophone.current = false;
        listen();
        return;
      }
      stop();
      setStatus("Microphone unavailable. Type your message instead.");
    }
  };

  const startMicrophone = async () => {
    stop();
    clearTimeout(timer.current);
    setMessage("");
    setResult(null);
    setOfferGoogle(false);
    conversing.current = !mobile;
    setListening(true);
    if (shareMicrophone.current) {
      const token = revision.current;
      setStatus("Opening microphone…");
      try {
        const track = await openMicrophone();
        if (token !== revision.current) { track.stop(); return; }
        track.onended = () => { stop(); setStatus("Microphone disconnected. Tap Speak to reconnect."); };
        microphone.current = track;
      } catch (error) {
        if (token !== revision.current) return;
        stop();
        const denied = error instanceof DOMException && error.name === "NotAllowedError";
        if (denied) remember({ resume: false });
        setStatus(denied
          ? "Microphone access was denied. Check your browser’s site settings, or type a message."
          : "Microphone unavailable. Check your input device, or type a message.");
        return;
      }
    }
    if (!mobile) remember({ resume: true });
    listen();
  };

  // Pick a conversation back up on returning, but only where microphone access was already granted.
  const resume = useRef(startMicrophone);
  resume.current = startMicrophone;
  useEffect(() => {
    if (mobile || !saved.resume || !Dictation || !navigator.permissions) return;
    const token = revision.current;
    navigator.permissions.query({ name: "microphone" as PermissionName }).then(
      ({ state }) => { if (state === "granted" && token === revision.current && !document.hidden) resume.current(); },
      () => {},
    );
  }, [mobile, saved, Dictation]);

  const toggleMicrophone = () => {
    if (!Dictation) { setStatus(dictationUnavailable()); return; }
    if (listening) {
      // On phones, finishing a turn keeps what was heard; on desktop, Stop ends the conversation.
      if (mobile) recognition.current?.stop();
      else { stop(); remember({ resume: false }); setStatus("Stopped listening."); }
      return;
    }
    if (mobile) prepareToSpeak();
    startMicrophone();
  };

  const known = from === "auto" ? detected : from;
  const terms = result && result.source !== result.target ? glossary.termsIn(message, result.source, result.target) : [];
  const tooLong = message.length > GOOGLE_LIMIT;
  return (
    <>
      <div className="toolbar">
        <label className="inline">From
          <select value={from} onChange={(event) => {
            const code = event.target.value;
            changeLanguages(code, code === to ? (code === "en" ? "es" : "en") : to);
          }}>
            <option value="auto">Auto-detect</option>
            {codes.map((code) => <option key={code} value={code}>{nativeNameOf(code)}</option>)}
          </select>
        </label>
        <button type="button" aria-label="Swap languages" disabled={!known || known === to} onClick={() => changeLanguages(to, known)}>
          <ArrowLeftRight aria-hidden size={16} />
        </button>
        <label className="inline">To
          <select value={to} onChange={(event) => changeLanguages(event.target.value === from ? "auto" : from, event.target.value)}>
            {codes.map((code) => <option key={code} value={code}>{nativeNameOf(code)}</option>)}
          </select>
        </label>
      </div>
      <label className="stack">Message
        <textarea rows={3} dir="auto" value={message} onChange={(event) => edit(event.target.value)} />
      </label>
      <div className="row">
        <button type="button" className="primary" onClick={toggleMicrophone}>
          {listening ? <Square aria-hidden size={16} /> : <Mic aria-hidden size={16} />}
          {listening ? (mobile ? "Finish turn" : "Stop listening") : "Speak"}
        </button>
        <button type="button" onClick={translateNow}>Translate</button>
      </div>
      <p role="status">{status}</p>
      {result && (
        <section aria-label="Translation" className="panel" ref={output}>
          <p className="interpretation" lang={result.target} dir="auto">{result.text}</p>
          <ListenButton text={result.text} language={result.target}>Read aloud</ListenButton>
          {result.note === "Automatic translation." && (
            <>
              {terms.length > 0 && (
                <dl className="trade-terms">
                  {terms.map(({ term, translation }) => <div key={term}><dt>{term}</dt><dd lang={result.target} dir="auto">{translation}</dd></div>)}
                </dl>
              )}
              <small className="muted">
                {terms.length > 0 && "The words above are from the BuildLingo dictionary. Trust them over the sentence. "}
                Automatic translations can be wrong. Confirm safety instructions with a person.
              </small>
            </>
          )}
        </section>
      )}
      {offerGoogle && (
        <p>
          <a className="button" href={googleTranslateUrl(message, known || "auto", to)} target="_blank" rel="noopener noreferrer">Open Google Translate</a>{" "}
          <small className="muted">
            {tooLong
              ? "This message is too long to open in one piece. Paste smaller sections into Google Translate."
              : "Opens in a new tab and sends this message to Google."}
          </small>
        </p>
      )}
      <small className="muted">
        {Dictation
          ? "Your browser may process audio through its speech service. BuildLingo never records or stores your voice. If dictation mishears you, choose your language under From."
          : dictationUnavailable()}
      </small>
    </>
  );
}
