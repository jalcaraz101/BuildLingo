import { useQueryClient } from "@tanstack/react-query";
import { useDeferredValue, useState } from "react";
import { ApiError, api } from "../../api/client";
import { usePage } from "../../api/queries";
import type { ManagedUser, Person } from "../../api/types";
import { Empty, FormError, Loaded, PageTitle, Pager, useSubmit } from "../../components/ui";
import { useToast } from "../../state/toast";

interface RosterEntry { id: number; instructor: Person; student: Person }
const PATH = "admin/roster/";

function AddStudents({ instructor }: { instructor: number }) {
  const client = useQueryClient();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [chosen, setChosen] = useState<ReadonlyMap<number, string>>(new Map());
  const students = usePage<ManagedUser>("admin/users/", { role: "student", active: "true", search: useDeferredValue(search), page, page_size: 12 });
  const form = useSubmit(async () => {
    await api(PATH, { method: "POST", body: { instructor, students: [...chosen.keys()] } });
    setChosen(new Map());
    toast("Students assigned.");
    await client.invalidateQueries({ queryKey: [PATH] });
  });
  const toggle = (user: ManagedUser) => {
    const next = new Map(chosen);
    if (!next.delete(user.id)) next.set(user.id, user.name);
    setChosen(next);
  };
  return (
    <form className="panel stack" onSubmit={form.onSubmit}>
      <h2>Add students</h2>
      <label className="inline">Search <input type="search" value={search} placeholder="Name or email" onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
      <Loaded query={students}>
        {(data) => (
          <>
            {data.count === 0 && <p className="muted">No students found.</p>}
            <div className="options">{data.results.map((user) => <label key={user.id} className="option"><input type="checkbox" checked={chosen.has(user.id)} onChange={() => toggle(user)} /> <span>{user.name}<br /><small className="muted">{user.email}</small></span></label>)}</div>
            <Pager page={data.page} pages={data.pages} onPage={setPage} />
          </>
        )}
      </Loaded>
      {chosen.size > 0 && <p>Selected: {[...chosen.values()].join(", ")}</p>}
      <FormError error={form.error} />
      <button className="primary" disabled={form.pending || chosen.size === 0}>Assign {chosen.size || ""} to this instructor</button>
    </form>
  );
}

function Roster({ instructor }: { instructor: number }) {
  const client = useQueryClient();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const roster = usePage<RosterEntry>(PATH, { instructor, page });
  const remove = (entry: RosterEntry) =>
    api(`${PATH}${entry.id}/`, { method: "DELETE" })
      .then(() => { setPage(1); return client.invalidateQueries({ queryKey: [PATH] }); })
      .catch((error: unknown) => toast(error instanceof ApiError ? error.message : "Couldn’t remove that student."));
  return (
    <section className="panel">
      <h2>Current students</h2>
      <Loaded query={roster}>
        {(data) => data.count === 0 ? <Empty>No students assigned yet.</Empty> : (
          <>
            <ul className="plain">{data.results.map((entry) => <li key={entry.id} className="row between"><span>{entry.student.name} <small className="muted">{entry.student.email}</small></span><button type="button" aria-label={`Remove ${entry.student.name}`} onClick={() => remove(entry)}>Remove</button></li>)}</ul>
            <Pager page={data.page} pages={data.pages} onPage={setPage} />
          </>
        )}
      </Loaded>
    </section>
  );
}

export function RosterPage() {
  const instructors = usePage<ManagedUser>("admin/users/", { role: "instructor", active: "true", page_size: 100 });
  const [selected, setSelected] = useState<number | null>(null);
  return (
    <>
      <PageTitle lead="Instructors can only see students on their own roster.">Class Rosters</PageTitle>
      <Loaded query={instructors}>
        {(data) => {
          const instructor = selected ?? data.results[0]?.id;
          if (!instructor) return <Empty>Create an instructor account first, under Accounts.</Empty>;
          return (
            <>
              <div className="toolbar"><label className="inline">Instructor<select value={instructor} onChange={(event) => setSelected(Number(event.target.value))}>{data.results.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select></label></div>
              <div className="split" key={instructor}><Roster instructor={instructor} /><AddStudents instructor={instructor} /></div>
            </>
          );
        }}
      </Loaded>
    </>
  );
}
