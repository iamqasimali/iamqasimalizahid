import { useState, type FormEvent, type ReactNode } from "react";
import { friendlyAuthError, isValidEmail, validateNewPassword } from "../lib/auth";
import { db } from "../lib/supabase";
import { Button, ErrorNote, Field, inputClass } from "../ui";

const Card = ({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) => (
  <div className="flex min-h-screen items-center justify-center bg-sand px-4">
    <div className="w-full max-w-sm rounded-panel border border-line bg-white p-8 shadow-sm">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="mt-1 mb-6 text-sm text-muted">{subtitle}</p>
      {children}
    </div>
  </div>
);

const Notice = ({ message }: { message?: string }) =>
  message ? (
    <p role="status" className="mb-4 rounded-xl border border-line bg-sand px-4 py-3 text-sm">
      {message}
    </p>
  ) : null;

const PasswordInput = ({
  value,
  onChange,
  autoComplete,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  label: string;
}) => {
  const [shown, setShown] = useState(false);
  return (
    <Field label={label}>
      <span className="relative block">
        <input
          className={`${inputClass} pr-16`}
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full px-2 py-1 text-xs text-muted hover:bg-sand hover:text-ink"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        >
          {shown ? "Hide" : "Show"}
        </button>
      </span>
    </Field>
  );
};

/** Sign in, or ask for a password-reset email. There is no sign-up: the one account is made in Supabase. */
export const Login = ({
  notice,
  startInForgot = false,
  onClearNotice,
}: {
  notice?: string;
  startInForgot?: boolean;
  onClearNotice?: () => void;
}) => {
  const [mode, setMode] = useState<"sign-in" | "forgot">(startInForgot ? "forgot" : "sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const switchTo = (next: typeof mode) => {
    setMode(next);
    setError(undefined);
    setSent(false);
    onClearNotice?.();
  };

  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    if (!isValidEmail(email)) return setError("Enter a full email address.");
    setBusy(true);
    setError(undefined);
    onClearNotice?.();
    const { error: signInError } = await db().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (signInError) setError(friendlyAuthError(signInError, "sign-in"));
  };

  const requestReset = async (event: FormEvent) => {
    event.preventDefault();
    if (!isValidEmail(email)) return setError("Enter a full email address.");
    setBusy(true);
    setError(undefined);
    onClearNotice?.();
    const { error: resetError } = await db().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/admin`,
    });
    setBusy(false);
    // The same answer whether or not the email has an account, so the form can't be used to find accounts.
    const problem = friendlyAuthError(resetError, "reset-request");
    if (problem) setError(problem);
    else setSent(true);
  };

  if (mode === "forgot") {
    return (
      <Card title="Reset your password" subtitle="We'll email you a link to choose a new password.">
        <Notice message={notice} />
        <ErrorNote message={error} />
        {sent ? (
          <div className="space-y-4 text-sm">
            <p>
              If that email has an account, a reset link is on its way. Open it in this same browser, because the link
              only works where you asked for it.
            </p>
            <Button variant="light" className="w-full" onClick={() => switchTo("sign-in")}>
              Back to sign in
            </Button>
          </div>
        ) : (
          <form onSubmit={requestReset} className="space-y-4" noValidate>
            <Field label="Email">
              <input
                className={inputClass}
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Sending…" : "Email me a reset link"}
            </Button>
            <button type="button" className="w-full text-sm text-muted hover:text-ink" onClick={() => switchTo("sign-in")}>
              Back to sign in
            </button>
          </form>
        )}
      </Card>
    );
  }

  return (
    <Card title="Invoicing" subtitle="Private area. Sign in to continue.">
      <Notice message={notice} />
      <ErrorNote message={error} />
      <form onSubmit={signIn} className="space-y-4" noValidate>
        <Field label="Email">
          <input
            className={inputClass}
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <PasswordInput label="Password" autoComplete="current-password" value={password} onChange={setPassword} />
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? "Signing in…" : "Sign in"}
        </Button>
        <button type="button" className="w-full text-sm text-muted hover:text-ink" onClick={() => switchTo("forgot")}>
          Forgot your password?
        </button>
      </form>
    </Card>
  );
};

/** Shown after a reset link brings you back: choose a new password, then carry on into the app. */
export const ResetPassword = ({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) => {
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const problems = validateNewPassword(password, repeat);
    setErrors(problems);
    if (problems.length) return;
    setBusy(true);
    const { error } = await db().auth.updateUser({ password });
    if (error) {
      setBusy(false);
      setErrors([friendlyAuthError(error, "new-password") ?? "That didn't work. Try again."]);
      return;
    }
    // Sign out every other browser that was signed in with the old password.
    await db().auth.signOut({ scope: "others" });
    setBusy(false);
    onDone();
  };

  return (
    <Card title="Choose a new password" subtitle="Use at least 12 characters. A password manager makes this easy.">
      <ErrorNote message={errors} />
      <form onSubmit={submit} className="space-y-4" noValidate>
        <PasswordInput label="New password" autoComplete="new-password" value={password} onChange={setPassword} />
        <PasswordInput label="Repeat new password" autoComplete="new-password" value={repeat} onChange={setRepeat} />
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? "Saving…" : "Save new password"}
        </Button>
        <button type="button" className="w-full text-sm text-muted hover:text-ink" onClick={onCancel}>
          Cancel and sign out
        </button>
      </form>
    </Card>
  );
};
