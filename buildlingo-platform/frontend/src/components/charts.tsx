import type { DailyTotal, TradeAccuracy } from "../api/types";

/** Questions answered per day for the last 30 days; missing days are real zeros. */
export function DailyChart({ data }: { data: DailyTotal[] }) {
  const byDay = new Map(data.map((row) => [row.day, row]));
  const today = new Date();
  const days = Array.from({ length: 30 }, (_, index) => {
    const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - 29 + index));
    const day = date.toISOString().slice(0, 10);
    return byDay.get(day) ?? { day, answers: 0, correct: 0 };
  });
  const max = Math.max(...days.map((row) => row.answers));
  const total = days.reduce((sum, row) => sum + row.answers, 0);
  if (total === 0) return <p className="muted">No activity in the last 30 days.</p>;
  const label = (day: string) =>
    new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
  return (
    <figure className="chart">
      <div className="columns" role="img" aria-label={`${total} questions answered in 30 days; busiest day ${max}.`}>
        {days.map((row) => (
          <div key={row.day} className="column" data-tip={`${label(row.day)}: ${row.answers} answered, ${row.correct} correct`}>
            <span style={{ height: `${(row.answers / max) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="row between muted small" aria-hidden="true">
        <span>{label(days[0]!.day)}</span><span>Peak {max} a day</span><span>{label(days[29]!.day)}</span>
      </div>
      <details>
        <summary>View as table</summary>
        <table>
          <thead><tr><th scope="col">Day (UTC)</th><th scope="col">Answered</th><th scope="col">Correct</th></tr></thead>
          <tbody>
            {days.filter((row) => row.answers > 0).map((row) => (
              <tr key={row.day}><th scope="row">{label(row.day)}</th><td>{row.answers}</td><td>{row.correct}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

export function TradeAccuracyTable({ rows }: { rows: TradeAccuracy[] }) {
  if (!rows.length) return <p className="muted">No answers recorded yet.</p>;
  return (
    <table>
      <thead><tr><th scope="col">Trade</th><th scope="col">Answered</th><th scope="col" className="wide">Accuracy</th></tr></thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.trade}>
            <th scope="row">{row.trade}</th>
            <td>{row.answers}</td>
            <td>
              <div className="meter">
                <span className="track"><span style={{ width: `${row.accuracy ?? 0}%` }} /></span>
                <span>{row.accuracy ?? 0}%</span>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
