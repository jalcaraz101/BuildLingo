import { useState } from "react";
import { Link } from "react-router-dom";
import { usePage, useResource } from "../../api/queries";
import type { DailyTotal, Role } from "../../api/types";
import { DailyChart } from "../../components/charts";
import { Empty, Loaded, PageTitle, Pager, Stat } from "../../components/ui";
import { formatDate } from "../../lib/text";

interface Overview {
  users: Record<Role, number>;
  active: { day: number; week: number; month: number };
  unassigned_students: number;
  assignments: number;
  quizzes_completed: number;
  terms: number;
  daily: DailyTotal[];
}

export function OverviewPage() {
  const overview = useResource<Overview>("admin/overview/");
  return (
    <>
      <PageTitle>Admin Overview</PageTitle>
      <Loaded query={overview}>
        {(data) => (
          <>
            {data.unassigned_students > 0 && (
              <p className="panel">{data.unassigned_students.toLocaleString()} {data.unassigned_students === 1 ? "student has" : "students have"} no instructor. <Link to="/admin/roster">Assign students</Link></p>
            )}
            <div className="stats">
              <Stat value={data.users.student.toLocaleString()} label="Students" />
              <Stat value={data.users.instructor.toLocaleString()} label="Instructors" />
              <Stat value={data.active.day.toLocaleString()} label="Active today" />
              <Stat value={data.active.week.toLocaleString()} label="Active in 7 days" />
              <Stat value={data.active.month.toLocaleString()} label="Active in 30 days" />
              <Stat value={data.quizzes_completed.toLocaleString()} label="Quizzes completed" />
              <Stat value={data.assignments.toLocaleString()} label="Assignments" />
              <Stat value={data.terms.toLocaleString()} label="Vocabulary terms" />
            </div>
            <section className="panel"><h2>Platform activity, last 30 days</h2><DailyChart data={data.daily} /></section>
          </>
        )}
      </Loaded>
    </>
  );
}

interface AuditEntry {
  id: number;
  actor_email: string | null;
  action: string;
  target_type: string;
  target_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export function AuditPage() {
  const [page, setPage] = useState(1);
  const entries = usePage<AuditEntry>("admin/audit/", { page });
  return (
    <>
      <PageTitle lead="A record of administrative and account changes.">Audit Log</PageTitle>
      <Loaded query={entries}>
        {(data) => data.count === 0 ? <Empty>Nothing recorded yet.</Empty> : (
          <section className="panel">
            <div className="scroll">
              <table>
                <thead><tr><th scope="col">When</th><th scope="col">Who</th><th scope="col">Action</th><th scope="col">Target</th><th scope="col">Details</th></tr></thead>
                <tbody>
                  {data.results.map((row) => (
                    <tr key={row.id}>
                      <td>{formatDate(row.created_at, true)}</td><td>{row.actor_email ?? "—"}</td><td>{row.action}</td><td>{row.target_type} {row.target_id}</td>
                      <td><code>{Object.keys(row.metadata).length ? JSON.stringify(row.metadata) : ""}</code></td>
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
