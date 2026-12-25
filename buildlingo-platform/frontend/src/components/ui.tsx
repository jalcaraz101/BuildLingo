import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { ApiError } from "../api/client";
import { useLanguage } from "../state/language";

export function PageTitle({ children, lead, actions }: { children: string; lead?: ReactNode; actions?: ReactNode }) {
  const { t } = useLanguage();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.title = `${children} | BuildLingo`;
    // Move screen readers and keyboard users to the new page.
    heading.current?.focus({ preventScroll: true });
  }, [children]);
  return (
    <header className="page-title">
      <div className="row between">
        <h1 ref={heading} tabIndex={-1}>{t(children)}</h1>
        {actions && <div className="row">{actions}</div>}
      </div>
      {lead && <p className="lead">{lead}</p>}
    </header>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return <p className="muted" role="status">{label}</p>;
}

export function ErrorNote({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="panel" role="alert">
      <p>{error instanceof ApiError ? error.message : "Something went wrong. Try again."}</p>
      {onRetry && <button type="button" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function Loaded<T>({ query, children }: {
  query: { data: T | undefined; error: unknown; refetch: () => unknown };
  children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) return children(query.data);
  if (query.error) return <ErrorNote error={query.error} onRetry={() => query.refetch()} />;
  return <Loading />;
}

export function Field({ label, error, hint, children }: {
  label: string;
  error?: string;
  hint?: string;
  children: (props: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({ id, ...(error ? { "aria-invalid": true } : {}), ...(note ? { "aria-describedby": `${id}-note` } : {}) })}
      {note && <small id={`${id}-note`} className={error ? "error-text" : "muted"}>{note}</small>}
    </div>
  );
}

/** Runs a form submission, tracking the pending state and the server's error messages. */
export function useSubmit(action: (values: FormData, form: HTMLFormElement) => Promise<unknown>) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    setPending(true);
    setError(null);
    try {
      await action(new FormData(form), form);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught : new ApiError(0, "Something went wrong. Try again."));
    } finally {
      setPending(false);
    }
  };
  return { onSubmit, pending, error, fields: error?.fields ?? {} };
}

export function FormError({ error }: { error: ApiError | null }) {
  return <div role="alert">{error && <p className="error-text">{error.message}</p>}</div>;
}

export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (page: number) => void }) {
  const { t } = useLanguage();
  if (pages <= 1) return null;
  const first = Math.max(1, Math.min(page - 2, pages - 4));
  const numbers = Array.from({ length: Math.min(5, pages) }, (_, index) => first + index);
  return (
    <nav className="pager" aria-label="Pages">
      <button type="button" disabled={page === 1} onClick={() => onPage(1)}>{t("First")}</button>
      <button type="button" disabled={page === 1} onClick={() => onPage(page - 1)}>{t("Prev")}</button>
      {numbers.map((n) => (
        <button
          key={n} type="button" className={n === page ? "on" : ""} onClick={() => onPage(n)}
          aria-label={`Page ${n}`} aria-current={n === page ? "page" : undefined}
        >
          {n}
        </button>
      ))}
      <button type="button" disabled={page === pages} onClick={() => onPage(page + 1)}>{t("Next")}</button>
      <button type="button" disabled={page === pages} onClick={() => onPage(pages)}>{t("Last")}</button>
      <span className="muted">Page {page} / {pages}</span>
    </nav>
  );
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => element?.close();
  }, []);
  return (
    <dialog
      ref={dialog} aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === dialog.current) onClose(); }}
    >
      <div className="dialog-body">
        <div className="row between">
          <h2 id={titleId}>{title}</h2>
          <button type="button" onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Stat({ value, label }: { value: ReactNode; label: string }) {
  return <div className="stat"><strong>{value}</strong><small>{label}</small></div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
