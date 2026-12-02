"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login, type LoginState } from "./actions";

const initialState: LoginState = {};

export default function LoginPage() {
  const [state, formAction, pending] = useActionState(login, initialState);

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-bold">Log in to SkillForge</h1>

      <form action={formAction} className="flex flex-col gap-4">
        <input
          name="email"
          type="email"
          placeholder="Email"
          required
          className="rounded border border-gray-500 bg-transparent p-3"
        />
        <input
          name="password"
          type="password"
          placeholder="Password"
          required
          className="rounded border border-gray-500 bg-transparent p-3"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded bg-blue-600 p-3 font-semibold text-white disabled:opacity-50"
        >
          {pending ? "Logging in..." : "Log in"}
        </button>
      </form>

      {state.error && <p className="text-red-400">{state.error}</p>}

      <p className="text-sm">
        New here?{" "}
        <Link href="/signup" className="text-blue-400 underline">
          Create an account
        </Link>
      </p>
    </main>
  );
}