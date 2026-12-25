import type { AssignmentStatus, HistoryItem, ProgressSummary } from "../api/types";
import { usePage } from "../api/queries";
import { formatDate, percent } from "../lib/text";
import { useLanguage } from "../state/language";
import { useState } from "react";
import { DailyChart, TradeAccuracyTable } from "./charts";
import { Loaded, Pager, Stat } from "./ui";

export const STATUS: Record<AssignmentStatus, string> = {
  assigned: "Not started", in_progress: "In progress", completed: "Completed",
};

export const score = (row: { score: number | null; total: number | null }) =>
  row.total === null ? "—" : `${row.score} / ${row.total}`;

/** One learner's progress, shown to the learner and to their instructor. */
export function ProgressPanels({ progress }: { progress: ProgressSummary }) {
  const { nameOf } = useLanguage();
  return (
    <>
      <div className="stats">
        <Stat value={progress.answers.toLocaleString()} label="Questions answered" />
        <Stat value={percent(progress.accuracy)} label="Accuracy" />
        <Stat value={progress.lessons.filter((row) => row.completed_at).length} label="Lessons completed" />
        <Stat value={progress.missions_completed} label="Missions completed" />
        <Stat value={progress.to_review.reduce((sum, row) => sum + row.count, 0)} label="Terms to review" />
      </div>
      <section className="panel"><h2>Daily practice</h2><DailyChart data={progress.daily} /></section>
      <div className="split">
        <section className="panel"><h2>Accuracy by trade</h2><TradeAccuracyTable rows={progress.trades} /></section>
        <section className="panel">
          <h2>Lessons</h2>
          {progress.lessons.length === 0 ? <p className="muted">No lessons started yet.</p> : (
            <table>
              <thead><tr><th scope="col">Lesson</th><th scope="col">Language</th><th scope="col">Last quiz</th></tr></thead>
              <tbody>
                {progress.lessons.map((row) => (
                  <tr key={row.lesson + row.language}>
                    <th scope="row">{row.title}</th><td>{nameOf(row.language)}</td>
                    <td>{row.completed_at ? `${row.last_score} / ${row.last_total}` : "In progress"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </>
  );
}

export function QuizHistory({ path }: { path: string }) {
  const { nameOf } = useLanguage();
  const [page, setPage] = useState(1);
  const history = usePage<HistoryItem>(path, { page, page_size: 10 });
  return (
    <section className="panel">
      <h2>Quiz history</h2>
      <Loaded query={history}>
        {(data) => data.count === 0 ? <p className="muted">No quizzes taken yet.</p> : (
          <>
            <div className="scroll">
              <table>
                <thead><tr><th scope="col">Quiz</th><th scope="col">Type</th><th scope="col">Language</th><th scope="col">Score</th><th scope="col">Started</th></tr></thead>
                <tbody>
                  {data.results.map((row) => (
                    <tr key={row.id}>
                      <th scope="row">{row.title}</th><td className="capitalize">{row.source}</td><td>{nameOf(row.language)}</td>
                      <td>{row.completed_at ? score(row) : `${row.answered} of ${row.total} answered`}</td><td>{formatDate(row.started_at)}</td>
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
  );
}
