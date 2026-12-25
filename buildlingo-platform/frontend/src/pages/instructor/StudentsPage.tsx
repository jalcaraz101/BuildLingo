import { useDeferredValue, useState } from "react";
import { Link } from "react-router-dom";
import { usePage, useResource } from "../../api/queries";
import type { DailyTotal, StudentRow, TradeAccuracy } from "../../api/types";
import { DailyChart, TradeAccuracyTable } from "../../components/charts";
import { Empty, Loaded, PageTitle, Pager, Stat } from "../../components/ui";
import { formatDate, percent } from "../../lib/text";
import { useSession } from "../../state/session";

interface Analytics {
  students: number;
  active_students: number;
  answers: number;
  accuracy: number | null;
  trades: TradeAccuracy[];
  most_missed: { term_id: number; term: string; students: number }[];
  daily: DailyTotal[];
}

export function StudentsPage() {
  const { user } = useSession();
  const [search, setSearch] = useState("");
  const [activity, setActivity] = useState("");
  const [ordering, setOrdering] = useState("name");
  const [page, setPage] = useState(1);
  const students = usePage<StudentRow>("classroom/students/", {
    search: useDeferredValue(search), activity: activity || undefined, ordering, page,
  });
  const analytics = useResource<Analytics>("classroom/analytics/");
  return (
    <>
      <PageTitle actions={<a className="button" href="/api/v1/classroom/report.csv">Download progress report (CSV)</a>}>
        {user?.role === "admin" ? "Student Progress" : "My Students"}
      </PageTitle>
      <Loaded query={analytics}>
        {(data) => (
          <div className="stats">
            <Stat value={data.students.toLocaleString()} label="Students" />
            <Stat value={data.active_students.toLocaleString()} label="Active in 7 days" />
            <Stat value={data.answers.toLocaleString()} label="Questions answered" />
            <Stat value={percent(data.accuracy)} label="Class accuracy" />
          </div>
        )}
      </Loaded>
      <section className="panel">
        <div className="toolbar">
          <label className="inline">Search <input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Name or email" /></label>
          <label className="inline">Activity
            <select value={activity} onChange={(event) => { setActivity(event.target.value); setPage(1); }}>
              <option value="">Everyone</option><option value="active">Active in 7 days</option><option value="inactive">Inactive for 7 days</option>
            </select>
          </label>
          <label className="inline">Sort by
            <select value={ordering} onChange={(event) => { setOrdering(event.target.value); setPage(1); }}>
              <option value="name">Name</option><option value="activity">Recent activity</option><option value="answers">Questions answered</option>
            </select>
          </label>
        </div>
        <Loaded query={students}>
          {(data) => data.count === 0
            ? <Empty>{search || activity ? "No students match these filters." : "No students yet. An administrator assigns students to instructors."}</Empty>
            : (
              <>
                <div className="scroll">
                  <table aria-busy={students.isPlaceholderData}>
                    <thead><tr><th scope="col">Student</th><th scope="col">Answered</th><th scope="col">Accuracy</th><th scope="col">Lessons</th><th scope="col">Assignments</th><th scope="col">Last active</th></tr></thead>
                    <tbody>
                      {data.results.map((row) => (
                        <tr key={row.id}>
                          <th scope="row"><Link to={`/instructor/students/${row.id}`}>{row.name}</Link><br /><small className="muted">{row.email}</small></th>
                          <td>{row.answers}</td><td>{percent(row.accuracy)}</td><td>{row.lessons_completed}</td>
                          <td>{row.assignments_completed} / {row.assignments_total}</td><td>{formatDate(row.last_activity_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pager page={data.page} pages={data.pages} onPage={setPage} />
              </>
            )}
        </Loaded>
      </section>
      {analytics.data && (
        <>
          <section className="panel"><h2>Class practice, last 30 days</h2><DailyChart data={analytics.data.daily} /></section>
          <div className="split">
            <section className="panel"><h2>Accuracy by trade</h2><TradeAccuracyTable rows={analytics.data.trades} /></section>
            <section className="panel">
              <h2>Most-missed terms</h2>
              {analytics.data.most_missed.length === 0 ? <p className="muted">Nothing to review right now.</p> : (
                <table>
                  <thead><tr><th scope="col">Term</th><th scope="col">Students still missing it</th></tr></thead>
                  <tbody>{analytics.data.most_missed.map((row) => <tr key={row.term_id}><th scope="row">{row.term}</th><td>{row.students}</td></tr>)}</tbody>
                </table>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}
