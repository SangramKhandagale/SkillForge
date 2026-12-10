"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import AuthShell from "../components/AuthShell";
import { login, type LoginState } from "./actions";

const initialState: LoginState = {};

const INPUT = "w-full rounded-2xl border border-sf-line bg-sf-soft px-4 py-3.5 transition outline-none placeholder:text-sf-muted/70 hover:border-sf-accent/60 focus:border-sf-accent focus:ring-4 focus:ring-sf-accent/20";

export default function LoginPage() {
  const [state, formAction, pending] = useActionState(login, initialState);
  // Keeps the email filled in if the login fails.
  const [email, setEmail] = useState("");
  const [show, setShow] = useState(false);

  return (
    <AuthShell title="Welcome back" subtitle="Log in to continue your preparation.">
      <form action={formAction} className="flex flex-col gap-5">
        <div className="grid gap-2">
          <label htmlFor="email" className="text-sm font-semibold">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required value={email} onChange={(e) => setEmail(e.target.value)} className={INPUT} />
        </div>

        <div className="grid gap-2">
          <label htmlFor="password" className="text-sm font-semibold">Password</label>
          <div className="relative">
            <input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" placeholder="Enter your password" required className={`${INPUT} pr-20`} />
            <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute inset-y-0 right-2 cursor-pointer px-3 text-sm font-semibold text-sf-accent">
              {show ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        {state.error && (
          <p role="alert" className="rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm font-medium text-sf-danger">
            {state.error}
          </p>
        )}

        <button type="submit" disabled={pending} className="sf-btn flex cursor-pointer items-center justify-center gap-2 rounded-full py-3.5 font-semibold disabled:cursor-wait disabled:opacity-70">
          {pending && <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />}
          {pending ? "Logging in..." : "Log in"}
        </button>
      </form>

      <p className="mt-8 text-center text-sm text-sf-muted">
        New here?{" "}
        <Link href="/signup" className="font-semibold text-sf-accent hover:underline">Create an account</Link>
      </p>
    </AuthShell>
  );
}