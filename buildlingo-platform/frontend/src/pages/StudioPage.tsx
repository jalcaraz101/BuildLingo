import { useState } from "react";
import { Link } from "react-router-dom";
import { usePracticeContent } from "../api/queries";
import { ConversationPractice } from "../components/ConversationPractice";
import { MissionPractice } from "../components/MissionPractice";
import { PageBlocks } from "../components/PageBlocks";
import { Loaded, PageTitle } from "../components/ui";
import { useSession } from "../state/session";

export function StudioPage() {
  const { user } = useSession();
  const content = usePracticeContent();
  const [tab, setTab] = useState<"conversations" | "missions">("conversations");
  return (
    <>
      <PageTitle
        lead="Practice jobsite conversations and missions."
        actions={user?.role === "admin" && <Link className="button" to="/resources">Resources</Link>}
      >
        One trade. Many languages.
      </PageTitle>
      <div className="toolbar" role="group" aria-label="Activity">
        <button type="button" aria-pressed={tab === "conversations"} className={tab === "conversations" ? "on" : ""} onClick={() => setTab("conversations")}>Conversations</button>
        <button type="button" aria-pressed={tab === "missions"} className={tab === "missions" ? "on" : ""} onClick={() => setTab("missions")}>Jobsite Missions</button>
      </div>
      <Loaded query={content}>
        {(data) => (
          <section className="panel">
            {tab === "conversations"
              ? <ConversationPractice title="Jobsite conversation practice" scenarios={data.scenarios}
                  instructions="Choose a scenario. Practice each turn, then reveal or listen to the Spanish." />
              : <MissionPractice missions={data.missions} />}
          </section>
        )}
      </Loaded>
      <PageBlocks page="studio" />
    </>
  );
}
