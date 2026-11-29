"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import BbuMark from "@/components/BbuMark";

export default function Login({ state, min }: { state: "missing" | "weak" | "ok"; min: number }) {
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pw) { setError("Enter the Studio password."); return; }
    setBusy(true); setError("");
    const res = await fetch("/api/studio/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) }).catch(() => null);
    if (res?.ok) { router.replace("/studio"); router.refresh(); return; }
    const msg = await res?.json().then((j: { error?: string }) => j.error).catch(() => null);
    setError(msg ?? "Couldn't reach the dev server. Is npm run dev still running?");
    setBusy(false);
  };

  return (
    <div className="studio st-login">
      <div className="st-login-card">
        <div className="st-login-brand"><BbuMark /><span>Studio</span></div>
        {state === "ok" ? (
          <form onSubmit={submit} noValidate>
            <h1>Sign in to write</h1>
            <p className="st-sub">Studio edits the posts on this computer.</p>
            <label className="st-field">
              <span>Password</span>
              <input type="password" autoComplete="current-password" autoFocus value={pw} aria-invalid={!!error} aria-describedby={error ? "login-err" : undefined}
                onChange={(e) => { setPw(e.target.value); if (error) setError(""); }} />
            </label>
            {error && <p id="login-err" className="st-login-err" role="alert">{error}</p>}
            <button type="submit" className="st-btn is-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
          </form>
        ) : (
          <div>
            <h1>{state === "missing" ? "Set a Studio password first" : "Use a longer password"}</h1>
            <p className="st-sub">{state === "missing" ? "Studio stays locked until it has a password." : `STUDIO_PASSWORD needs at least ${min} characters.`}</p>
            <ol className="st-login-steps">
              <li>In the project folder, create or open <code>.env.local</code>. Git never commits that file.</li>
              <li>Add a line with a password of {min}+ characters: <code>STUDIO_PASSWORD=your-long-password</code></li>
              <li>Stop <code>npm run dev</code> and start it again, then reload this page.</li>
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
