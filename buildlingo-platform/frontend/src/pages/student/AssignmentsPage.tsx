import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../api/client";
import { usePage, useVocabulary } from "../../api/queries";
import type { Attempt, MyAssignment } from "../../api/types";
import { score, STATUS } from "../../components/progress";
import { QuizRunner } from "../../components/QuizRunner";
import { Empty, Loaded, PageTitle, Pager } from "../../components/ui";
import { formatDate } from "../../lib/text";
import { useLanguage } from "../../state/language";

const PATH = "classroom/my/assignments/";

export function MyAssignmentsPage() {
  const { nameOf } = useLanguage();
  const [page, setPage] = useState(1);
  const assignments = usePage<MyAssignment>(PATH, { page });
  return (
    <>
      <PageTitle>My Assignments</PageTitle>
      <Loaded query={assignments}>
        {(data) => data.count === 0 ? <Empty>No assignments yet. Your instructor’s assignments will appear here.</Empty> : (
          <>
            {data.results.map((item) => {
              const overdue = item.status !== "completed" && item.due_at !== null && new Date(item.due_at) < new Date();
              return (
                <article key={item.id} className="panel row between">
                  <div>
                    <h2>{item.title}</h2>
                    <p className="muted">
                      {item.instructor} · {item.question_count} questions · {nameOf(item.language)}
                      {item.due_at && ` · Due ${formatDate(item.due_at, true)}`}
                    </p>
                    {item.instructions && <p className="prewrap">{item.instructions}</p>}
                    <p><span className="badge">{overdue ? "Overdue" : STATUS[item.status]}</span> {item.status === "completed" && score(item)}</p>
                  </div>
                  <Link className={item.status === "completed" ? "button" : "button primary"} to={`/assignments/${item.id}`}>
                    {{ assigned: "Start", in_progress: "Continue", completed: "View score" }[item.status]}
                  </Link>
                </article>
              );
            })}
            <Pager page={data.page} pages={data.pages} onPage={setPage} />
          </>
        )}
      </Loaded>
    </>
  );
}

function Assignment({ attempt }: { attempt: Attempt }) {
  const vocabulary = useVocabulary(attempt.language);
  const client = useQueryClient();
  return (
    <Loaded query={vocabulary}>
      {(data) => (
        <QuizRunner attempt={attempt} vocabulary={data}>
          <Link className="button primary" to="/assignments" onClick={() => client.invalidateQueries({ queryKey: [PATH] })}>Back to assignments</Link>
          <Link className="button" to={`/missed?language=${attempt.language}`}>Practice missed terms</Link>
        </QuizRunner>
      )}
    </Loaded>
  );
}

export function TakeAssignmentPage() {
  const { id } = useParams();
  // Starting is idempotent on the server, so this also resumes. Never reuse an old copy.
  const attempt = useQuery({
    queryKey: ["assignment-attempt", id],
    queryFn: () => api<Attempt>(`${PATH}${id}/start/`, { method: "POST" }),
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
  });
  return (
    <>
      <PageTitle actions={<Link className="button" to="/assignments">All assignments</Link>}>Assignment</PageTitle>
      <section className="panel narrow">
        <Loaded query={attempt}>{(data) => <><h2>{data.title}</h2><Assignment attempt={data} /></>}</Loaded>
      </section>
    </>
  );
}
