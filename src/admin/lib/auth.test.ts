import { describe, expect, it } from "vitest";
import { cleanedAddress, friendlyAuthError, isValidEmail, readAuthRedirect, validateNewPassword } from "./auth";

describe("new password checks", () => {
  it("accepts a long matching password", () => {
    expect(validateNewPassword("correct horse battery", "correct horse battery")).toEqual([]);
  });
  it("asks for at least 12 characters", () => {
    expect(validateNewPassword("short", "short")).toEqual(["Use at least 12 characters."]);
  });
  it("catches a repeat that doesn't match", () => {
    expect(validateNewPassword("correct horse battery", "correct horse batery")).toEqual(["The two passwords don't match."]);
  });
  it("refuses passwords bcrypt would cut off", () => {
    const long = "a".repeat(73);
    expect(validateNewPassword(long, long)).toEqual(["Use at most 72 characters."]);
  });
  it("refuses leading or trailing spaces, which are easy to type by mistake", () => {
    expect(validateNewPassword(" correct horse battery", " correct horse battery")).toEqual([
      "Remove the spaces at the start or end.",
    ]);
  });
});

describe("email check", () => {
  it("tells real-looking emails from typos", () => {
    expect(isValidEmail("me@example.com")).toBe(true);
    expect(isValidEmail(" me@example.com ")).toBe(true);
    expect(isValidEmail("me@example")).toBe(false);
    expect(isValidEmail("me example.com")).toBe(false);
  });
});

describe("auth error wording", () => {
  it("never says whether an account exists on sign-in", () => {
    const wrongPassword = friendlyAuthError({ code: "invalid_credentials", status: 400 }, "sign-in");
    const noSuchUser = friendlyAuthError({ code: "user_not_found", status: 400 }, "sign-in");
    expect(wrongPassword).toBe(noSuchUser);
    expect(wrongPassword).toBe("That email and password don't match.");
  });
  it("stays silent on reset requests so emails can't be probed", () => {
    expect(friendlyAuthError({ code: "user_not_found", status: 400 }, "reset-request")).toBeUndefined();
  });
  it("explains rate limits and network trouble", () => {
    expect(friendlyAuthError({ code: "over_email_send_rate_limit", status: 429 }, "reset-request")).toMatch(/Too many tries/);
    expect(friendlyAuthError({ name: "AuthRetryableFetchError", message: "Failed to fetch" }, "sign-in")).toMatch(/connection/);
  });
  it("explains new-password problems", () => {
    expect(friendlyAuthError({ code: "same_password", status: 422 }, "new-password")).toMatch(/current password/);
    expect(friendlyAuthError({ code: "session_not_found", status: 403 }, "new-password")).toMatch(/new reset link/);
  });
  it("returns nothing when there is no error", () => {
    expect(friendlyAuthError(null, "sign-in")).toBeUndefined();
  });
});

describe("links back from Supabase emails", () => {
  it("spots an expired reset link in the query", () => {
    const result = readAuthRedirect("?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid", "");
    expect(result.error).toMatch(/expired or was already used/);
  });
  it("spots an error in the hash too", () => {
    expect(readAuthRedirect("", "#error=access_denied&error_code=otp_expired").error).toMatch(/expired/);
  });
  it("never shows the description text from the link, which anyone could write", () => {
    const result = readAuthRedirect("?error=x&error_code=weird&error_description=Call+this+number", "");
    expect(result.error).toBe("That link didn't work. Ask for a new one below.");
  });
  it("sees a one-time code and leaves app routes alone", () => {
    expect(readAuthRedirect("?code=abc", "")).toEqual({ hasAuthParams: true, hasCode: true, error: undefined });
    expect(readAuthRedirect("", "#/invoices/123")).toEqual({ hasAuthParams: false, hasCode: false, error: undefined });
  });
  it("removes the code and errors from the address bar but keeps the page", () => {
    expect(cleanedAddress("/admin", "?code=abc", "")).toBe("/admin");
    expect(cleanedAddress("/admin", "?error=x&error_code=otp_expired&keep=1", "#error=x")).toBe("/admin?keep=1");
    expect(cleanedAddress("/admin", "?code=abc", "#/invoices/1")).toBe("/admin#/invoices/1");
  });
});
