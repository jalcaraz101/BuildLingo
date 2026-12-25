import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { usePage, useResource } from "../../api/queries";
import type { Feedback, Person, ProgressSummary } from "../../api/types";
import { ContinueLearning } from "../../components/ContinueLearning";
import { ProgressPanels, QuizHistory } from "../../components/progress";
import { Loaded, PageTitle, Pager } from "../../components/ui";
import { formatDate } from "../../lib/text";
import { useToast } from "../../state/toast";

const FEEDBACK = "classroom/my/feedback/";

function FeedbackPanel() {
  const client = useQueryClient();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const feedback = usePage<Feedback>(FEEDBACK, { page, page_size: 5 });
  const markRead = () =>
    api(FEEDBACK, { method: "POST" })
      .then(() => client.invalidateQueries({ queryKey: [FEEDBACK] }))
      .catch(() => toast("Couldn’t mark feedback as read. Try again."));
  return (
    <section className="panel">
      <Loaded query={feedback}>
        {(data) => (
          <>
            <div className="row between">
              <h2>Instructor feedback</h2>
              {data.results.some((item) => !item.read_at) && <button type="button" onClick={markRead}>Mark all as read</button>}
            </div>
            {data.count === 0 && <p className="muted">Feedback from your instructor will appear here.</p>}
            <ul className="plain">
              {data.results.map((item) => (
                <li key={item.id} className="note">
                  {!item.read_at && <span className="badge">New</span>}
                  <p className="prewrap">{item.body}</p>
                  <small>{item.instructor} · {formatDate(item.created_at)}{item.assignment_title && ` · ${item.assignment_title}`}</small>
                </li>
              ))}
            </ul>
            <Pager page={data.page} pages={data.pages} onPage={setPage} />
          </>
        )}
      </Loaded>
    </section>
  );
}

export function ProgressPage() {
  const summary = useResource<ProgressSummary>("progress/summary/");
  const instructors = useResource<Person[]>("classroom/my/instructors/");
  return (
    <>
      <PageTitle actions={<><ContinueLearning /><Link className="button primary" to="/quiz">Practice now</Link></>}>My Progress</PageTitle>
      <Loaded query={summary}>{(data) => <ProgressPanels progress={data} />}</Loaded>
      <div className="split">
        <FeedbackPanel />
        <section className="panel">
          <h2>My instructors</h2>
          <Loaded query={instructors}>
            {(data) => data.length === 0 ? <p className="muted">You haven’t been assigned an instructor yet.</p> : (
              <ul className="plain">{data.map((person) => <li key={person.id}>{person.name} · <a href={`mailto:${person.email}`}>{person.email}</a></li>)}</ul>
            )}
          </Loaded>
        </section>
      </div>
      <QuizHistory path="progress/attempts/" />
    </>
  );
}
