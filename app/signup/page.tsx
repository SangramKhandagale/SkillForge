"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import AuthShell from "../components/AuthShell";
import { signup, type SignupState } from "./actions";

const initialState: SignupState = {};

const INPUT = "w-full rounded-2xl border border-sf-line bg-sf-soft px-4 py-3.5 transition outline-none placeholder:text-sf-muted/70 hover:border-sf-accent/60 focus:border-sf-accent focus:ring-4 focus:ring-sf-accent/20";

export default function SignupPage() {
  const [state, formAction, pending] = useActionState(signup, initialState);
  // Keeps the fields filled in if signup fails.
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);

  const enough = password.length >= 8;

  if (state.success) {
    return (
      <AuthShell title="Account created" subtitle="Welcome to SkillForge.">
        <div role="status" className="grid justify-items-center gap-5 text-center">
          <span className="sf-grad sf-float grid size-20 place-items-center rounded-full text-4xl font-bold text-sf-on">✓</span>
          <p className="text-sf-muted">If we sent you a confirmation email, open it first. Then log in.</p>
          <Link href="/login" className="sf-btn w-full rounded-full py-3.5 font-semibold">Go to log in</Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Create your account" subtitle="Start building your interview roadmap.">
      <form action={formAction} className="flex flex-col gap-5">
        <div className="grid gap-2">
          <label htmlFor="name" className="text-sm font-semibold">Your name</label>
          <input id="name" name="name" type="text" autoComplete="name" placeholder="Full name" required value={name} onChange={(e) => setName(e.target.value)} className={INPUT} />
        </div>

        <div className="grid gap-2">
          <label htmlFor="email" className="text-sm font-semibold">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required value={email} onChange={(e) => setEmail(e.target.value)} className={INPUT} />
        </div>

        <div className="grid gap-2">
          <label htmlFor="password" className="text-sm font-semibold">Password</label>
          <div className="relative">
            <input id="password" name="password" type={show ? "text" : "password"} autoComplete="new-password" placeholder="Create a password" required minLength={8} aria-describedby="password-hint" value={password} onChange={(e) => setPassword(e.target.value)} className={`${INPUT} pr-20`} />
            <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute inset-y-0 right-2 cursor-pointer px-3 text-sm font-semibold text-sf-accent">
              {show ? "Hide" : "Show"}
            </button>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-sf-soft" aria-hidden="true">
            <div className="sf-grad h-full rounded-full transition-all duration-300" style={{ width: `${Math.min(password.length / 8, 1) * 100}%` }} />
          </div>
          <p id="password-hint" className={`text-xs ${enough ? "font-semibold text-sf-accent" : "text-sf-muted"}`}>
            {enough ? "✓ Length looks good" : "At least 8 characters"}
          </p>
        </div>

        {state.error && (
          <p role="alert" className="rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm font-medium text-sf-danger">
            {state.error}
          </p>
        )}

        <button type="submit" disabled={pending} className="sf-btn flex cursor-pointer items-center justify-center gap-2 rounded-full py-3.5 font-semibold disabled:cursor-wait disabled:opacity-70">
          {pending && <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />}
          {pending ? "Creating account..." : "Sign up"}
        </button>
      </form>

      <p className="mt-8 text-center text-sm text-sf-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-sf-accent hover:underline">Log in</Link>
      </p>
    </AuthShell>
  );
}