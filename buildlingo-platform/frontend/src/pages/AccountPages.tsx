import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import { useSite } from "../api/queries";
import type { User } from "../api/types";
import { Field, FormError, PageTitle, useSubmit } from "../components/ui";
import { PracticeLanguage } from "../components/PracticeLanguage";
import { useSession } from "../state/session";
import { useToast } from "../state/toast";

const HOME: Record<User["role"], string> = { student: "/progress", instructor: "/instructor", admin: "/admin" };
const PASSWORD_HINT = "At least 10 characters. A few unrelated words work well.";

function useDestination() {
  const from = (useLocation().state as { from?: string } | null)?.from;
  return (user: User) => from ?? HOME[user.role];
}

export function LoginPage() {
  const { user, signIn } = useSession();
  const destination = useDestination();
  /** Set by five clicks on the logo. */
  const forAdmin = Boolean((useLocation().state as { admin?: boolean } | null)?.admin);
  const registration = useSite().data?.registration_open;
  const form = useSubmit((values) => signIn(String(values.get("email")), String(values.get("password"))));
  if (user && (!forAdmin || user.role === "admin")) return <Navigate to={destination(user)} replace />;
  return (
    <>
      {forAdmin ? (
        <PageTitle lead={user ? `You’re signed in as ${user.email}, which isn’t an admin account. Sign in as an admin to continue.` : "Manage cards, pages, accounts, and class rosters."}>Admin sign in</PageTitle>
      ) : (
        <PageTitle lead="Keep your progress on every device, receive assignments, and see instructor feedback.">Sign in</PageTitle>
      )}
      <form className="panel form" onSubmit={form.onSubmit}>
        <Field label="Email" error={form.fields.email}>{(props) => <input {...props} name="email" type="email" autoComplete="username" required />}</Field>
        <Field label="Password" error={form.fields.password}>{(props) => <input {...props} name="password" type="password" autoComplete="current-password" required />}</Field>
        <FormError error={form.error} />
        <button className="primary" disabled={form.pending}>{form.pending ? "Signing in…" : "Sign in"}</button>
        <p className="row"><Link to="/forgot-password">Forgot password?</Link>{registration && !forAdmin && <Link to="/register">Create a student account</Link>}</p>
      </form>
    </>
  );
}

export function RegisterPage() {
  const { user, register } = useSession();
  const registration = useSite().data?.registration_open;
  const form = useSubmit((values) => register(Object.fromEntries(values) as Record<string, string>));
  if (user) return <Navigate to="/progress" replace />;
  if (registration === false) return <PageTitle lead="New accounts are created by an administrator.">Registration is closed</PageTitle>;
  return (
    <>
      <PageTitle lead="Instructor accounts are created by an administrator.">Create a student account</PageTitle>
      <form className="panel form" onSubmit={form.onSubmit}>
        <Field label="First name" error={form.fields.first_name}>{(props) => <input {...props} name="first_name" autoComplete="given-name" maxLength={150} required />}</Field>
        <Field label="Last name" error={form.fields.last_name}>{(props) => <input {...props} name="last_name" autoComplete="family-name" maxLength={150} required />}</Field>
        <Field label="Email" error={form.fields.email}>{(props) => <input {...props} name="email" type="email" autoComplete="username" required />}</Field>
        <Field label="Password" error={form.fields.password} hint={PASSWORD_HINT}>{(props) => <input {...props} name="password" type="password" autoComplete="new-password" minLength={10} required />}</Field>
        <FormError error={form.error} />
        <button className="primary" disabled={form.pending}>{form.pending ? "Creating account…" : "Create account"}</button>
        <p><Link to="/login">I already have an account</Link></p>
      </form>
    </>
  );
}

export function ForgotPage() {
  const [sent, setSent] = useState(false);
  const form = useSubmit(async (values) => {
    await api("auth/password/reset/", { method: "POST", body: { email: values.get("email") } });
    setSent(true);
  });
  return (
    <>
      <PageTitle>Reset your password</PageTitle>
      {sent ? <p className="panel" role="status">If that email has an account, a reset link is on its way. It works for two hours.</p> : (
        <form className="panel form" onSubmit={form.onSubmit}>
          <Field label="Email" error={form.fields.email}>{(props) => <input {...props} name="email" type="email" autoComplete="username" required />}</Field>
          <FormError error={form.error} />
          <button className="primary" disabled={form.pending}>Send reset link</button>
        </form>
      )}
    </>
  );
}

export function ResetPage() {
  const { uid, token } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const form = useSubmit(async (values) => {
    await api("auth/password/reset/confirm/", { method: "POST", body: { uid, token, new_password: values.get("new_password") } });
    toast("Password saved. Sign in to continue.");
    navigate("/login", { replace: true });
  });
  return (
    <>
      <PageTitle>Choose a new password</PageTitle>
      <form className="panel form" onSubmit={form.onSubmit}>
        <Field label="New password" error={form.fields.new_password} hint={PASSWORD_HINT}>{(props) => <input {...props} name="new_password" type="password" autoComplete="new-password" minLength={10} required />}</Field>
        <FormError error={form.error} />
        <button className="primary" disabled={form.pending}>Save password</button>
        {form.error && <Link to="/forgot-password">Request a new link</Link>}
      </form>
    </>
  );
}

export function AccountPage() {
  const { user, updateProfile, signOut } = useSession();
  const toast = useToast();
  const navigate = useNavigate();
  const profile = useSubmit(async (values) => {
    await updateProfile(Object.fromEntries(values) as Partial<User>);
    toast("Profile saved.");
  });
  const password = useSubmit(async (values, form) => {
    await api("auth/password/change/", { method: "POST", body: Object.fromEntries(values) });
    form.reset();
    toast("Password changed. Other devices have been signed out.");
  });
  const leave = useSubmit(async () => { await signOut(); navigate("/"); });
  if (!user) return null;
  return (
    <>
      <PageTitle lead={`${user.email} · ${user.role}`} actions={<form onSubmit={leave.onSubmit}><button disabled={leave.pending}>Sign out</button></form>}>My account</PageTitle>
      <FormError error={leave.error} />
      <form className="panel form" onSubmit={profile.onSubmit}>
        <h2>Profile</h2>
        <Field label="First name" error={profile.fields.first_name}>{(props) => <input {...props} name="first_name" defaultValue={user.first_name} autoComplete="given-name" maxLength={150} />}</Field>
        <Field label="Last name" error={profile.fields.last_name}>{(props) => <input {...props} name="last_name" defaultValue={user.last_name} autoComplete="family-name" maxLength={150} />}</Field>
        <FormError error={profile.error} />
        <button className="primary" disabled={profile.pending}>Save profile</button>
      </form>
      <section className="panel form"><h2>Practice</h2><PracticeLanguage /></section>
      <form className="panel form" onSubmit={password.onSubmit}>
        <h2>Change password</h2>
        <Field label="Current password" error={password.fields.current_password}>{(props) => <input {...props} name="current_password" type="password" autoComplete="current-password" required />}</Field>
        <Field label="New password" error={password.fields.new_password} hint={PASSWORD_HINT}>{(props) => <input {...props} name="new_password" type="password" autoComplete="new-password" minLength={10} required />}</Field>
        <FormError error={password.error} />
        <button className="primary" disabled={password.pending}>Change password</button>
      </form>
    </>
  );
}
