import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useMeta } from "../api/queries";
import { PageBlocks } from "../components/PageBlocks";
import { PracticeLanguage } from "../components/PracticeLanguage";
import { Loaded, PageTitle } from "../components/ui";
import { useLanguage } from "../state/language";
import { useSession } from "../state/session";

export function LanguagesPage() {
  const { display, setDisplay, t } = useLanguage();
  const meta = useMeta();
  return (
    <>
      <PageTitle>Languages</PageTitle>
      <Loaded query={meta}>
        {(data) => (
          <section className="panel">
            <div className="toolbar">
              <label className="inline">Display language
                <select value={display} onChange={(event) => setDisplay(event.target.value)}>
                  {data.languages.map((item) => <option key={item.code} value={item.code}>{item.native_name}</option>)}
                </select>
              </label>
              <PracticeLanguage />
            </div>
            <p>
              Description counts include translated usage notes and technical definitions; they do not certify
              translation accuracy. {data.usage_note_count.toLocaleString()} English source cards still contain general
              review notes rather than term-specific definitions.
            </p>
            <div className="scroll">
              <table>
                <caption>Translation coverage</caption>
                <thead><tr><th scope="col">{t("Languages")}</th><th scope="col">Terms</th><th scope="col">Descriptions / notes</th></tr></thead>
                <tbody>
                  {data.languages.map((item) => (
                    <tr key={item.code}>
                      <th scope="row" lang={item.code}>{item.native_name}</th>
                      <td>{data.coverage[item.code]?.words ?? 0} / {data.term_count}</td>
                      <td>{data.coverage[item.code]?.definitions ?? 0} / {data.term_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </Loaded>
      <PageBlocks page="languages" />
    </>
  );
}

const TOPICS: { title: string; to?: string; staff?: boolean; body: ReactNode }[] = [
  {
    title: "Dictionary", to: "/",
    body: (
      <ol>
        <li>Type a term, such as <strong>metal stud</strong> or <strong>barrote</strong>, in any language.</li>
        <li>Use the trade filter or language selector to narrow the results or change which language appears first.</li>
        <li>Tap the illustration to enlarge it, the speaker to hear the term, or the star to save the card to Favorites.</li>
        <li>Under Vocabulary type, choose Regional Spanish or a region to see where each variant is used. Usage can vary by crew and country.</li>
      </ol>
    ),
  },
  {
    title: "One trade. Many languages.", to: "/practice",
    body: (
      <ul>
        <li>Open Conversations, choose a scenario, and take turns reading the English and Spanish lines.</li>
        <li>In Jobsite Missions, select two illustrations and tap Check choices. After a correct answer, choose a Spanish reply. Missed terms appear in Terms to review.</li>
      </ul>
    ),
  },
  {
    title: "Live Interpreter", to: "/interpreter",
    body: (
      <>
        <p>Choose the target language under To. Leave From on Auto-detect or choose the language yourself, then type or tap Speak. On a computer, Speak starts automatic turn-taking until you stop it.</p>
        <p>Microphone input and free-form translation depend on your browser. When BuildLingo can’t translate a message, Open Google Translate sends it to Google in a new tab.</p>
      </>
    ),
  },
  { title: "Trade Learning", to: "/trade", body: <p>Choose a trade and the number of terms. Study the cards or take a quiz for that trade.</p> },
  { title: "Flashcards", to: "/flashcards", body: <p>Use Flip to reveal the translation, Listen to hear it, and Next to move on.</p> },
  { title: "Practice Quizzes", to: "/quiz", body: <p>Choose the correct translation and check the feedback. Missed answers are saved so you can retry them.</p> },
  { title: "Practice Missed Terms", to: "/missed", body: <p>Missed terms are kept separately for each language. Review the illustration, then tap Retry this term. A correct answer clears it.</p> },
  {
    title: "Instructor Mode", to: "/handouts", staff: true,
    body: (
      <ol>
        <li>Choose a trade and the number of terms, then tap Generate.</li>
        <li>Under Print version, choose a vocabulary handout, a written assessment, or a multiple-choice assessment.</li>
        <li>Print the student copy, then switch to the answer key. Don’t tap Generate in between, so the questions stay the same.</li>
        <li>Open Instructor Print Packs to build an illustrated handout from cards and conversations.</li>
      </ol>
    ),
  },
  { title: "Favorites", to: "/favorites", body: <p>Tap the star on a dictionary card to save it. Tap it again to remove it.</p> },
  {
    title: "Start Here for Apprentices", to: "/start",
    body: (
      <ol>
        <li>Choose a lesson and a practice language, work through the cards, then tap Start quick quiz.</li>
        <li>Use Continue learning on the quiz page to pick up where you left off.</li>
        <li>Open Conversations with the Foreman to role-play, or Job Interview Questions to prepare for an interview, including a mock apprenticeship interview.</li>
      </ol>
    ),
  },
  {
    title: "Your account", to: "/account",
    body: <p>You can use every learning tool without an account. Sign in to keep your progress on all your devices, receive assignments, and see your instructor’s feedback.</p>,
  },
  {
    title: "Troubleshooting",
    body: (
      <ul>
        <li><strong>No search results.</strong> Clear the search, switch to All trades and All vocabulary, and try a shorter term.</li>
        <li><strong>No audio.</strong> Check that the tab and device are unmuted, and that your device has a speech voice for the language.</li>
      </ul>
    ),
  },
];

export function HelpPage() {
  const { t } = useLanguage();
  const { user } = useSession();
  const staff = user !== null && user.role !== "student";
  return (
    <>
      <PageTitle>Help</PageTitle>
      <section className="panel stack">
        {staff && (
          <details>
            <summary>Instructor Manual</summary>
            <p className="muted">This manual describes the original BuildLingo. Some screens have since moved.</p>
            <a className="button" href="/brand/instructor-manual.pdf" download="BuildLingo_CITF_Instructor_Manual.pdf">Download Instructor Manual (PDF)</a>
          </details>
        )}
        {TOPICS.filter((topic) => staff || !topic.staff).map(({ title, to, body }, index) => (
          <details key={title} open={index === 0}>
            <summary>{t(title)}</summary>
            {body}
            {to && <Link className="button" to={to}>Open {t(title)}</Link>}
          </details>
        ))}
      </section>
      <PageBlocks page="help" />
    </>
  );
}

const External = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
);

export function ResourcesPage() {
  return (
    <>
      <PageTitle lead="Supplement this interactive field glossary with published construction-language references.">Trusted resources</PageTitle>
      <section className="panel">
        <h2>Wiley Dictionary of Civil Engineering and Construction</h2>
        <p>A published technical English–Spanish / Spanish–English reference for construction and engineering vocabulary.</p>
        <External href="https://onlinelibrary.wiley.com/doi/book/10.1002/9780470172711">Explore the Wiley reference</External>
      </section>
      <section className="panel">
        <h2>Healthcare construction &amp; ICRA</h2>
        <p>Use the facility’s infection prevention requirements and project ICRA for worksite decisions.</p>
        <p><External href="https://www.cdc.gov/infection-control/hcp/environmental-control/recommendations.html">CDC environmental infection control recommendations</External></p>
        <p><External href="https://www.ashe.org/system/files/media/file/2022/08/ICRA%202.0%20Tool%20%2B%20Permit.pdf">ASHE ICRA 2.0 tool and permit</External></p>
      </section>
      <section className="panel">
        <h2>Translation notes</h2>
        <p>Spanish varies by region and trade. BuildLingo includes commonly used alternatives, especially U.S. and Mexican jobsite vocabulary. Verify terminology for formal training, engineering specifications, and safety-critical procedures.</p>
      </section>
      <PageBlocks page="resources" />
    </>
  );
}
