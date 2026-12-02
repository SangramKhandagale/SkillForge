"use client";

import { useActionState } from "react";
import { signup, type SignupState } from "./actions";

const initialState: SignupState = {};

export default function SignupPage() {
  const [state, formAction, pending] = useActionState(signup, initialState);

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-bold">Create your SkillForge account</h1>

      <form action={formAction} className="flex flex-col gap-4">
        <input
          name="name"
          type="text"
          placeholder="Your name"
          required
          className="rounded border border-gray-500 bg-transparent p-3"
        />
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
          placeholder="Password (min 8 characters)"
          required
          minLength={8}
          className="rounded border border-gray-500 bg-transparent p-3"
        />

        <button
          type="submit"
          disabled={pending}
          className="rounded bg-blue-600 p-3 font-semibold text-white disabled:opacity-50"
        >
          {pending ? "Creating account..." : "Sign up"}
        </button>
      </form>

      {state.error && <p className="text-red-400">{state.error}</p>}
      {state.success && (
        <p className="text-green-400">Account created ✅ (login page comes next)</p>
      )}
    </main>
  );
}