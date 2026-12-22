"use client";

import { useEffect, useState, type FormEvent } from "react";

export default function ResetPassword() {
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    setToken(new URLSearchParams(location.hash.slice(1)).get("token") ?? "");
    history.replaceState(null, "", location.pathname);
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get("password") !== form.get("confirm")) {
      setMessage("The passwords do not match.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password: form.get("password") }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Please try again.");
      setToken("");
      setDone(true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main style={{ maxWidth: 460, margin: "10vh auto", padding: 24 }}>
      <h1>Choose a new password</h1>
      {done ? (
        <p>
          Your password has been updated. <a href="/login">Sign in</a> with your
          new password and email OTP.
        </p>
      ) : (
        <>
          <p>Use at least 12 characters. This link can be used once.</p>
          <form onSubmit={submit} style={{ display: "grid", gap: 16 }}>
            <label>
              New password
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
                style={{ display: "block", width: "100%", padding: 12 }}
              />
            </label>
            <label>
              Confirm new password
              <input
                name="confirm"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
                style={{ display: "block", width: "100%", padding: 12 }}
              />
            </label>
            <button
              disabled={busy || !token}
              type="submit"
              style={{ padding: 14 }}
            >
              {busy ? "Updating…" : "Update password"}
            </button>
          </form>
          {!token && <p>Open the password-reset link from your email.</p>}
          <p role="alert">{message}</p>
        </>
      )}
    </main>
  );
}
