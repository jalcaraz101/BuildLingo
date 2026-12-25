import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../../api/client";
import { useMeta, usePage, usePracticeContent, useResource } from "../../api/queries";
import type { Assignment, Recipient, StudentRow } from "../../api/types";
import { score, STATUS } from "../../components/progress";
import { Dialog, Empty, Field, FormError, Loaded, PageTitle, Pager, useSubmit } from "../../components/ui";
import { formatDate } from "../../lib/text";
import { useLanguage } from "../../state/language";
import { useToast } from "../../state/toast";

const PATH = "classroom/assignments/";
const toIso = (value: FormDataEntryValue | null) => (value ? new Date(String(value)).toISOString() : null);
/** ISO date to the local format a datetime-local input expects. */
const toLocalInput = (value: string | null) => {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

function NewAssignment({ onClose }: { onClose: () => void }) {
  const { languages, practice } = useLanguage();
  const meta = useMeta();
  const lessons = usePracticeContent().data?.lessons ?? [];
  const client = useQueryClient();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const students = usePage<StudentRow>("classroom/students/", { page });
  const form = useSubmit(async (values) => {
    const [kind, slug] = String(values.get("topic")).split(":");
    await api(PATH, {
      method: "POST",
      body: {
        title: values.get("title"), instructions: values.get("instructions"), language: values.get("language"),
        question_count: Number(values.get("question_count")), due_at: toIso(values.get("due_at")),
        [kind!]: slug, student_ids: [...chosen],
      },
    });
    toast("Assignment created.");
    await client.invalidateQueries({ queryKey: [PATH] });
    onClose();
  });
  const toggle = (ids: number[], on: boolean) => {
    const next = new Set(chosen);
    for (const id of ids) if (on) next.add(id); else next.delete(id);
    setChosen(next);
  };
  return (
    <Dialog title="New assignment" onClose={onClose}>
      <form className="stack" onSubmit={form.onSubmit}>
        <Field label="Title" error={form.fields.title}>{(props) => <input {...props} name="title" maxLength={200} required />}</Field>
        <Field label="Instructions (optional)" error={form.fields.instructions}>{(props) => <textarea {...props} name="instructions" rows={2} maxLength={4000} />}</Field>
        <Field label="Vocabulary" error={form.fields.lesson ?? form.fields.trade}>
          {(props) => (
            <select {...props} name="topic" required>
              <optgroup label="Lessons">{lessons.map((item) => <option key={item.slug} value={`lesson:${item.slug}`}>{item.title}</option>)}</optgroup>
              <optgroup label="Trades">{meta.data?.trades.map((item) => <option key={item.slug} value={`trade:${item.slug}`}>{item.name}</option>)}</optgroup>
            </select>
          )}
        </Field>
        <div className="split">
          <Field label="Language" error={form.fields.language}>
            {(props) => <select {...props} name="language" defaultValue={practice}>{languages.filter(({ code }) => code !== "en").map(({ code, name }) => <option key={code} value={code}>{name}</option>)}</select>}
          </Field>
          <Field label="Questions" error={form.fields.question_count} hint="Up to the number of terms in the topic.">{(props) => <input {...props} name="question_count" type="number" min={1} max={30} defaultValue={10} required />}</Field>
          <Field label="Due (optional)" error={form.fields.due_at}>{(props) => <input {...props} name="due_at" type="datetime-local" />}</Field>
        </div>
        <fieldset>
          <legend>Students ({chosen.size} selected)</legend>
          <Loaded query={students}>
            {(data) => {
              const ids = data.results.map((row) => row.id);
              if (!data.count) return <p>No students are assigned to you yet.</p>;
              return (
                <>
                  <label className="option"><input type="checkbox" checked={ids.every((id) => chosen.has(id))} onChange={(event) => toggle(ids, event.target.checked)} /> Everyone on this page</label>
                  <div className="options">
                    {data.results.map((row) => <label key={row.id} className="option"><input type="checkbox" checked={chosen.has(row.id)} onChange={(event) => toggle([row.id], event.target.checked)} /> {row.name}</label>)}
                  </div>
                  <Pager page={data.page} pages={data.pages} onPage={setPage} />
                </>
              );
            }}
          </Loaded>
          {form.fields.student_ids && <p className="error-text">{form.fields.student_ids}</p>}
        </fieldset>
        <FormError error={form.error} />
        <button className="primary" disabled={form.pending || chosen.size === 0}>Assign</button>
      </form>
    </Dialog>
  );
}

export function AssignmentsPage() {
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const assignments = usePage<Assignment>(PATH, { page });
  return (
    <>
      <PageTitle actions={<button type="button" className="primary" onClick={() => setCreating(true)}>New assignment</button>}>Assignments</PageTitle>
      {creating && <NewAssignment onClose={() => setCreating(false)} />}
      <Loaded query={assignments}>
        {(data) => data.count === 0 ? <Empty>No assignments yet. Create one to give your students a vocabulary quiz.</Empty> : (
          <section className="panel">
            <div className="scroll">
              <table>
                <thead><tr><th scope="col">Title</th><th scope="col">Vocabulary</th><th scope="col">Due</th><th scope="col">Completed</th></tr></thead>
                <tbody>
                  {data.results.map((row) => (
                    <tr key={row.id}>
                      <th scope="row"><Link to={`/instructor/assignments/${row.id}`}>{row.title}</Link></th>
                      <td>{row.topic}</td><td>{formatDate(row.due_at, true)}</td><td>{row.completed_count} / {row.recipient_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={data.page} pages={data.pages} onPage={setPage} />
          </section>
        )}
      </Loaded>
    </>
  );
}

function AssignmentEditor({ assignment }: { assignment: Assignment }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const url = `${PATH}${assignment.id}/`;
  const edit = useSubmit(async (values) => {
    await api(url, { method: "PATCH", body: { title: values.get("title"), instructions: values.get("instructions"), due_at: toIso(values.get("due_at")) } });
    toast("Assignment saved.");
    await Promise.all([client.invalidateQueries({ queryKey: [url] }), client.invalidateQueries({ queryKey: [PATH] })]);
  });
  const remove = useSubmit(async () => {
    await api(url, { method: "DELETE" });
    await client.invalidateQueries({ queryKey: [PATH] });
    navigate("/instructor/assignments");
  });
  return (
    <section className="panel">
      <form className="stack" onSubmit={edit.onSubmit}>
        <Field label="Title" error={edit.fields.title}>{(props) => <input {...props} name="title" defaultValue={assignment.title} maxLength={200} required />}</Field>
        <Field label="Instructions" error={edit.fields.instructions}>{(props) => <textarea {...props} name="instructions" defaultValue={assignment.instructions} rows={2} maxLength={4000} />}</Field>
        <Field label="Due" error={edit.fields.due_at}>{(props) => <input {...props} name="due_at" type="datetime-local" defaultValue={toLocalInput(assignment.due_at)} />}</Field>
        <FormError error={edit.error} />
        <div className="row"><button className="primary" disabled={edit.pending}>Save changes</button><button type="button" onClick={() => setConfirming(true)}>Delete assignment</button></div>
      </form>
      {confirming && (
        <Dialog title="Delete this assignment?" onClose={() => setConfirming(false)}>
          <form onSubmit={remove.onSubmit}>
            <p>Students will no longer see it. Answers already given still count toward their progress.</p>
            <FormError error={remove.error} />
            <button className="danger" disabled={remove.pending}>Delete assignment</button>
          </form>
        </Dialog>
      )}
    </section>
  );
}

export function AssignmentPage() {
  const { id } = useParams();
  const { nameOf } = useLanguage();
  const [page, setPage] = useState(1);
  const assignment = useResource<Assignment>(`${PATH}${id}/`);
  const results = usePage<Recipient>(`${PATH}${id}/results/`, { page });
  return (
    <Loaded query={assignment}>
      {(data) => (
        <>
          <PageTitle lead={`${data.topic} · ${nameOf(data.language)} · ${data.question_count} questions`} actions={<Link className="button" to="/instructor/assignments">All assignments</Link>}>{data.title}</PageTitle>
          <section className="panel">
            <h2>Results</h2>
            <Loaded query={results}>
              {(rows) => (
                <>
                  <table>
                    <thead><tr><th scope="col">Student</th><th scope="col">Status</th><th scope="col">Score</th><th scope="col">Completed</th></tr></thead>
                    <tbody>
                      {rows.results.map((row) => (
                        <tr key={row.id}>
                          <th scope="row"><Link to={`/instructor/students/${row.student.id}`}>{row.student.name}</Link></th>
                          <td>{STATUS[row.status]}</td><td>{row.status === "completed" ? score(row) : "—"}</td><td>{formatDate(row.completed_at, true)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <Pager page={rows.page} pages={rows.pages} onPage={setPage} />
                </>
              )}
            </Loaded>
          </section>
          <AssignmentEditor assignment={data} />
        </>
      )}
    </Loaded>
  );
}
