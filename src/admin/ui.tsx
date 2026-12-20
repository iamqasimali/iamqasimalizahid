import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { DisplayStatus } from "./lib/invoice";

// ---- Small building blocks.
export const Button = ({
  variant = "dark",
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "dark" | "light" | "danger" }) => {
  const look =
    variant === "dark"
      ? "bg-ink text-white hover:bg-ink-line"
      : variant === "danger"
        ? "border border-red-200 bg-white text-red-700 hover:bg-red-50"
        : "border border-line bg-white text-ink hover:bg-sand";
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition disabled:opacity-50 ${look} ${className}`}
      {...rest}
    />
  );
};

export const Field = ({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) => (
  <label className="block">
    <span className="mb-1 block text-xs font-medium tracking-wide text-muted uppercase">{label}</span>
    {children}
    {hint && <span className="mt-1 block text-xs text-subtle">{hint}</span>}
  </label>
);

export const inputClass =
  "w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-ink focus:ring-2 focus:ring-ink/10";

export const Panel = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <div className={`rounded-card border border-line bg-white p-5 ${className}`}>{children}</div>
);

export const PageTitle = ({ title, actions }: { title: string; actions?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
    <h1 className="text-2xl font-semibold">{title}</h1>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </div>
);

export const ErrorNote = ({ message }: { message?: string | string[] }) => {
  if (!message || (Array.isArray(message) && message.length === 0)) return null;
  const lines = Array.isArray(message) ? message : [message];
  return (
    <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
};

export const Loading = () => <p className="py-10 text-center text-sm text-muted">Loading…</p>;

const statusLook: Record<DisplayStatus, string> = {
  draft: "bg-sand text-muted",
  sent: "bg-blue-50 text-blue-800",
  overdue: "bg-red-50 text-red-800",
  paid: "bg-emerald-50 text-emerald-800",
  cancelled: "bg-studio text-subtle line-through",
};

export const StatusBadge = ({ status }: { status: DisplayStatus }) => (
  <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${statusLook[status]}`}>
    {status}
  </span>
);
