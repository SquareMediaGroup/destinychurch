"use client";

// The "Sign-in email" card on /admin/profile: change the address you sign in
// with. Two steps: the new address plus a code from the authenticator app, then
// the code we emailed to the new address. See lib/adminEmailChange.ts.

import { useState } from "react";
import { refreshAdminSession } from "@/lib/useAdminSession";

const FIELD =
  "w-full rounded-2xl border border-black/10 bg-[#f5f7fa] px-4 py-3 text-sm text-destiny-grey outline-none transition focus:border-destiny-orange focus:ring-2 focus:ring-destiny-orange/20 dark:bg-destiny-grey-800 dark:text-white";
const LABEL = "mb-1.5 block text-sm font-bold text-destiny-grey dark:text-white";
const HINT = "mt-1.5 text-xs text-destiny-grey/60 dark:text-white/60";
const PRIMARY =
  "rounded-full bg-destiny-orange px-5 py-2.5 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-50";
const QUIET =
  "rounded-full px-4 py-2 text-xs font-bold text-destiny-grey/60 transition hover:text-destiny-grey disabled:opacity-60 dark:text-white/60 dark:hover:text-white";

type Step = "closed" | "address" | "code";

async function post<T>(url: string, body: unknown): Promise<{ data: T } | { error: string }> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
    if (!res.ok || !data) return { error: data?.error ?? "Something went wrong. Please try again." };
    return { data };
  } catch {
    return { error: "Couldn't reach the server. Check your connection and try again." };
  }
}

export default function EmailSettings({ email }: { email: string | null }) {
  const [step, setStep] = useState<Step>("closed");
  const [newEmail, setNewEmail] = useState("");
  const [authenticatorCode, setAuthenticatorCode] = useState("");
  const [emailedCode, setEmailedCode] = useState("");
  const [ticket, setTicket] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [changedTo, setChangedTo] = useState<string | null>(null);

  function goTo(next: Step) {
    setStep(next);
    setError(null);
    setAuthenticatorCode("");
    setEmailedCode("");
    setTicket("");
    if (next === "closed") setNewEmail("");
  }

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await post<{ ticket: string }>("/api/admin/me/email", { email: newEmail, authenticatorCode });
    setBusy(false);
    if ("error" in result) return setError(result.error);
    goTo("code");
    setTicket(result.data.ticket);
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await post<{ email: string }>("/api/admin/me/email/confirm", { ticket, code: emailedCode });
    setBusy(false);
    if ("error" in result) return setError(result.error);
    goTo("closed");
    setChangedTo(result.data.email);
    refreshAdminSession();
  }

  const errorText = error ? (
    <p role="alert" className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
      {error}
    </p>
  ) : null;

  return (
    <section className="mb-6 rounded-2xl border border-black/5 bg-white p-6 shadow-sm dark:border-white/8 dark:bg-destiny-grey-900">
      <h2 className="text-base font-black text-destiny-grey dark:text-white">Sign-in email</h2>
      <p className="mt-1 text-sm leading-relaxed break-words text-destiny-grey/60 dark:text-white/60">
        You sign in with <strong className="text-destiny-grey dark:text-white">{changedTo ?? email ?? "no email"}</strong>.
        Admin alerts go to this address too.
      </p>

      {step === "closed" && changedTo ? (
        <p role="status" className="mt-4 rounded-2xl bg-green-600/10 px-4 py-3 text-sm text-green-800 dark:text-green-300">
          Email changed. Use {changedTo} next time you sign in, with the same password and authenticator app. We&apos;ve
          let your old address know.
        </p>
      ) : null}

      {step === "closed" ? (
        <button
          type="button"
          onClick={() => {
            setChangedTo(null);
            goTo("address");
          }}
          className="mt-5 rounded-full border border-black/10 px-4 py-2 text-xs font-bold text-destiny-grey transition hover:border-destiny-orange/40 hover:text-destiny-orange dark:border-white/10 dark:text-white"
        >
          Change email
        </button>
      ) : null}

      {step === "address" ? (
        <form onSubmit={sendCode} className="mt-5 max-w-sm space-y-4">
          <p className="rounded-2xl bg-destiny-orange/10 px-4 py-3 text-sm leading-relaxed text-destiny-grey dark:text-white">
            This is one account everywhere. If you use it for the Destiny One app, the D1 Admin app or the staff portal,
            your sign-in email changes there too.
          </p>
          <div>
            <label className={LABEL} htmlFor="new-email">
              New email
            </label>
            <input
              id="new-email"
              type="email"
              required
              autoFocus
              maxLength={254}
              autoComplete="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className={FIELD}
            />
            <p className={HINT}>We&apos;ll send a code here to check it&apos;s yours.</p>
          </div>
          <div>
            <label className={LABEL} htmlFor="email-authenticator-code">
              Authenticator code
            </label>
            <input
              id="email-authenticator-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              value={authenticatorCode}
              onChange={(e) => setAuthenticatorCode(e.target.value)}
              className={FIELD}
            />
            <p className={HINT}>The 6 digits in your authenticator app, so we know it&apos;s you.</p>
          </div>
          {errorText}
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" disabled={busy} className={PRIMARY}>
              {busy ? "Sending..." : "Send code"}
            </button>
            <button type="button" disabled={busy} onClick={() => goTo("closed")} className={QUIET}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {step === "code" ? (
        <form onSubmit={confirm} className="mt-5 max-w-sm space-y-4">
          <p className="text-sm leading-relaxed break-words text-destiny-grey dark:text-white">
            We&apos;ve emailed a code to <strong>{newEmail.trim()}</strong>. It works for 15 minutes. Your email
            hasn&apos;t changed yet.
          </p>
          <div>
            <label className={LABEL} htmlFor="emailed-code">
              Code from the email
            </label>
            <input
              id="emailed-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              autoFocus
              value={emailedCode}
              onChange={(e) => setEmailedCode(e.target.value)}
              className={FIELD}
            />
          </div>
          {errorText}
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" disabled={busy} className={PRIMARY}>
              {busy ? "Changing..." : "Change email"}
            </button>
            <button type="button" disabled={busy} onClick={() => goTo("address")} className={QUIET}>
              Start again
            </button>
            <button type="button" disabled={busy} onClick={() => goTo("closed")} className={QUIET}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
