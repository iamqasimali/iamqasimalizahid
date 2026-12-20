import { useState, type FormEvent } from "react";
import { db } from "../lib/supabase";
import { Button, ErrorNote, Field, inputClass } from "../ui";

export const Login = ({ notice }: { notice?: string }) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | undefined>(notice);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    const { error: signInError } = await db().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    // Same message for a wrong email or a wrong password, so the form doesn't reveal which accounts exist.
    if (signInError) setError("That email and password don't match.");
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-sand px-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-panel border border-line bg-white p-8 shadow-sm">
        <h1 className="text-xl font-semibold">Invoicing</h1>
        <p className="mt-1 mb-6 text-sm text-muted">Private area. Sign in to continue.</p>
        <ErrorNote message={error} />
        <div className="space-y-4">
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
          <Field label="Password">
            <input
              className={inputClass}
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "Signing in…" : "Sign in"}
          </Button>
        </div>
      </form>
    </div>
  );
};
