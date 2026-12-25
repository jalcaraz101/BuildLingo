import { useQueryClient } from "@tanstack/react-query";
import { useDeferredValue, useState } from "react";
import { api } from "../../api/client";
import { usePage } from "../../api/queries";
import type { ManagedUser } from "../../api/types";
import { Dialog, Empty, Field, FormError, Loaded, PageTitle, Pager, useSubmit } from "../../components/ui";
import { formatDate } from "../../lib/text";
import { useSession } from "../../state/session";
import { useToast } from "../../state/toast";

const PATH = "admin/users/";

function UserDialog({ user, onClose }: { user: ManagedUser | null; onClose: () => void }) {
  const client = useQueryClient();
  const toast = useToast();
  const self = useSession().user?.id === user?.id;
  const finish = async (message: string) => {
    toast(message);
    await client.invalidateQueries({ predicate: (query) => String(query.queryKey[0]).startsWith("admin/") });
    onClose();
  };
  const form = useSubmit(async (values) => {
    const body = { ...Object.fromEntries(values), ...(user && !self ? { is_active: values.has("is_active") } : {}) };
    await api(user ? `${PATH}${user.id}/` : PATH, { method: user ? "PATCH" : "POST", body });
    await finish(user ? "Account saved." : "Account created. An invitation email is on its way.");
  });
  const remove = useSubmit(async () => {
    await api(`${PATH}${user!.id}/`, { method: "DELETE" });
    await finish("Account deleted.");
  });
  return (
    <Dialog title={user ? "Edit account" : "New account"} onClose={onClose}>
      <form className="stack" onSubmit={form.onSubmit}>
        <Field label="First name" error={form.fields.first_name}>{(props) => <input {...props} name="first_name" defaultValue={user?.first_name} maxLength={150} required />}</Field>
        <Field label="Last name" error={form.fields.last_name}>{(props) => <input {...props} name="last_name" defaultValue={user?.last_name} maxLength={150} required />}</Field>
        <Field label="Email" error={form.fields.email}>{(props) => <input {...props} name="email" type="email" defaultValue={user?.email} required />}</Field>
        {!self && (
          <Field label="Role" error={form.fields.role} hint={user ? "Changing the role removes the person from class rosters." : undefined}>
            {(props) => <select {...props} name="role" defaultValue={user?.role ?? "student"}><option value="student">Student</option><option value="instructor">Instructor</option><option value="admin">Administrator</option></select>}
          </Field>
        )}
        {user && !self && <label className="option"><input type="checkbox" name="is_active" defaultChecked={user.is_active} /> Can sign in</label>}
        <FormError error={form.error} />
        <button className="primary" disabled={form.pending}>{user ? "Save account" : "Create and send invitation"}</button>
      </form>
      {user && !user.is_active && (
        <form className="danger-zone" onSubmit={remove.onSubmit}>
          <h3>Delete permanently</h3>
          <p>This erases the account and all of its learning records. It can’t be undone.</p>
          <label className="option"><input type="checkbox" required /> I want to erase {user.name}’s records</label>
          <FormError error={remove.error} />
          <button className="danger" disabled={remove.pending}>Delete account</button>
        </form>
      )}
    </Dialog>
  );
}

export function UsersPage() {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [active, setActive] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<ManagedUser | "new" | null>(null);
  const users = usePage<ManagedUser>(PATH, { search: useDeferredValue(search), role, active, page });
  return (
    <>
      <PageTitle actions={<button type="button" className="primary" onClick={() => setEditing("new")}>New account</button>}>Accounts</PageTitle>
      {editing && <UserDialog user={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      <section className="panel">
        <div className="toolbar">
          <label className="inline">Search <input type="search" value={search} placeholder="Name or email" onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
          <label className="inline">Role<select value={role} onChange={(event) => { setRole(event.target.value); setPage(1); }}><option value="">All roles</option><option value="student">Students</option><option value="instructor">Instructors</option><option value="admin">Administrators</option></select></label>
          <label className="inline">Status<select value={active} onChange={(event) => { setActive(event.target.value); setPage(1); }}><option value="">All</option><option value="true">Active</option><option value="false">Disabled</option></select></label>
        </div>
        <Loaded query={users}>
          {(data) => data.count === 0 ? <Empty>No accounts match these filters.</Empty> : (
            <>
              <div className="scroll">
                <table>
                  <thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Role</th><th scope="col">Status</th><th scope="col">Last sign-in</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
                  <tbody>
                    {data.results.map((user) => (
                      <tr key={user.id}>
                        <th scope="row">{user.name}</th><td>{user.email}</td><td className="capitalize">{user.role}</td><td>{user.is_active ? "Active" : "Disabled"}</td><td>{formatDate(user.last_login)}</td>
                        <td><button type="button" aria-label={`Edit ${user.name}`} onClick={() => setEditing(user)}>Edit</button></td>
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
    </>
  );
}
