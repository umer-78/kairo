"use client";

import { useState, type FormEvent } from "react";
import { LockKeyhole } from "lucide-react";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    const response = await fetch("/api/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
    if (response.ok) {
      const next = new URLSearchParams(window.location.search).get("next");
      window.location.assign(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
      return;
    }
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    setError(data.error ?? "Sign-in failed.");
    setBusy(false);
  }

  return <main className="flex min-h-screen items-center justify-center bg-[#f2f1eb] px-6 text-[#171a14]">
    <form onSubmit={submit} className="w-full max-w-[380px] rounded-[22px] border border-[#dfe1d6] bg-white p-7 shadow-[0_20px_60px_-30px_rgba(23,26,20,.35)]">
      <div className="flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[.2em] text-[#79836a]"><LockKeyhole size={13} /> Private workspace</div>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight">Sign in to Kairo</h1>
      <label htmlFor="password" className="mt-6 block text-xs font-medium text-[#5d6452]">Password</label>
      <input id="password" type="password" autoComplete="current-password" autoFocus value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border border-[#dfe1d6] bg-[#fafaf6] px-4 py-3 text-sm outline-none focus:border-[#171a14]" />
      {error && <p role="alert" className="mt-3 text-xs text-[#b4442c]">{error}</p>}
      <button type="submit" disabled={busy || !password} className="mt-5 w-full rounded-full bg-[#171a14] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Signing in…" : "Sign in"}</button>
    </form>
  </main>;
}
