import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../api/client";
import { usePage, useResource } from "../../api/queries";
import type { Feedback, MyAssignment, ProgressSummary, StudentRow } from "../../api/types";
import { ProgressPanels, QuizHistory, score, STATUS } from "../../components/progress";
import { Field, FormError, Loaded, PageTitle, Pager, useSubmit } from "../../components/ui";
import { formatDate } from "../../lib/text";
import { useSession } from "../../state/session";
import { useToast } from "../../state/toast";

interface Detail {
  student: StudentRow;
  progress: ProgressSummary;
  assignments: MyAssignment[];
}

function FeedbackPanel({ path }: { path: string }) {
  const { user } = useSession();
  const client = useQueryClient();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const feedback = usePage<Feedback>(path, { page, page_size: 5 });
  const form = useSubmit(async (values, element) => {
    await api(path, { method: "POST", body: { body: values.get("body") } });
    element.reset();
    toast("Feedback sent.");
    await client.invalidateQueries({ queryKey: [path] });
  });
  return (
    <section className="panel">
      <h2>Feedback</h2>
      {user?.role === "instructor" && (
        <form className="stack" onSubmit={form.onSubmit}>
          <Field label="Write feedback" error={form.fields.body}>{(props) => <textarea {...props} name="body" rows={3} maxLength={4000} required />}</Field>
          <FormError error={form.error} />
          <button className="primary" disabled={form.pending}>Send feedback</button>
        </form>
      )}
      <Loaded query={feedback}>
        {(data) => (
          <>
            {data.count === 0 && <p className="muted">No feedback yet.</p>}
            <ul className="plain">
              {data.results.map((item) => (
                <li key={item.id} className="note">
                  <p className="prewrap">{item.body}</p>
                  <small>{item.instructor} · {formatDate(item.created_at)} · {item.read_at ? "Read" : "Unread"}</small>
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

export function StudentPage() {
  const { id } = useParams();
  const base = `classroom/students/${id}/`;
  const detail = useResource<Detail>(base);
  return (
    <Loaded query={detail}>
      {({ student, progress, assignments }) => (
        <>
          <PageTitle lead={`${student.email} · Last active ${formatDate(student.last_activity_at)}`} actions={<Link className="button" to="/instructor">All students</Link>}>{student.name}</PageTitle>
          <ProgressPanels progress={progress} />
          <div className="split">
            <section className="panel">
              <h2>Assignments</h2>
              {assignments.length === 0 ? <p className="muted">No assignments yet.</p> : (
                <table>
                  <thead><tr><th scope="col">Assignment</th><th scope="col">Status</th><th scope="col">Score</th></tr></thead>
                  <tbody>{assignments.map((item) => <tr key={item.id}><th scope="row">{item.title}</th><td>{STATUS[item.status]}</td><td>{item.status === "completed" ? score(item) : "—"}</td></tr>)}</tbody>
                </table>
              )}
            </section>
            <FeedbackPanel path={`${base}feedback/`} />
          </div>
          <QuizHistory path={`${base}history/`} />
        </>
      )}
    </Loaded>
  );
}
