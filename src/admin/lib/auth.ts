// Pure helpers for the sign-in, reset-password and session flows. No network, so they are unit-tested.

export const MIN_PASSWORD_LENGTH = 12;
// Supabase hashes passwords with bcrypt, which ignores anything after 72 bytes.
export const MAX_PASSWORD_LENGTH = 72;

/** Checks a new password and its repeat. Returns problems in plain words; an empty list means it's fine. */
export const validateNewPassword = (password: string, repeat: string) => {
  const errors: string[] = [];
  if (password.length < MIN_PASSWORD_LENGTH) errors.push(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_LENGTH)
    errors.push(`Use at most ${MAX_PASSWORD_LENGTH} characters.`);
  if (password && password.trim() !== password) errors.push("Remove the spaces at the start or end.");
  if (password !== repeat) errors.push("The two passwords don't match.");
  return errors;
};

export const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

type AuthErrorLike = { code?: string; status?: number; message?: string; name?: string } | null | undefined;

/**
 * Turns a Supabase Auth error into a plain sentence. Sign-in failures always get the same sentence,
 * so the form never reveals which emails have an account.
 */
export const friendlyAuthError = (error: AuthErrorLike, during: "sign-in" | "reset-request" | "new-password") => {
  if (!error) return undefined;
  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();
  if (error.name === "AuthRetryableFetchError" || message.includes("failed to fetch") || message.includes("network"))
    return "I couldn't reach the server. Check your connection and try again.";
  if (code.startsWith("over_") || error.status === 429)
    return "Too many tries in a short time. Wait a few minutes, then try again.";
  if (during === "sign-in") return "That email and password don't match.";
  if (during === "reset-request") return undefined; // Never say whether the email exists.
  if (code === "same_password") return "That's your current password. Choose a new one.";
  if (code === "weak_password") return "Supabase says that password is too weak. Make it longer or less common.";
  if (code === "session_not_found" || code === "session_expired" || error.status === 401 || error.status === 403)
    return "This reset session has ended. Ask for a new reset link.";
  return "That didn't work. Try again, or ask for a new reset link.";
};

/** What a link back from a Supabase email says, read from the address bar. Uses fixed messages only. */
export const readAuthRedirect = (search: string, hash: string) => {
  const params = new URLSearchParams(search.replace(/^\?/, ""));
  // Errors can come back in the hash too, as #error=…&error_code=…
  const hashParams = new URLSearchParams(hash.replace(/^#/, "").includes("=") ? hash.replace(/^#\/?/, "") : "");
  const get = (key: string) => params.get(key) ?? hashParams.get(key);
  const errorCode = get("error_code");
  const error = get("error");
  const hasCode = params.has("code");

  if (errorCode || error) {
    const expired = errorCode === "otp_expired" || errorCode === "flow_state_expired" || errorCode === "flow_state_not_found";
    return {
      hasAuthParams: true,
      hasCode,
      error: expired
        ? "That reset link has expired or was already used. Ask for a new one below."
        : "That link didn't work. Ask for a new one below.",
    };
  }
  return { hasAuthParams: hasCode, hasCode, error: undefined as string | undefined };
};

/** The address to show once a link's one-time code or error has been read: same page, no auth params. */
export const cleanedAddress = (pathname: string, search: string, hash: string) => {
  const params = new URLSearchParams(search.replace(/^\?/, ""));
  for (const key of ["code", "error", "error_code", "error_description", "type"]) params.delete(key);
  const query = params.toString();
  const keepHash = hash.startsWith("#/") ? hash : "";
  return `${pathname}${query ? `?${query}` : ""}${keepHash}`;
};
