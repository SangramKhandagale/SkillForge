"use client";

import { useActionState, useState } from "react";
import { completeOnboarding, type OnboardingState } from "./actions";

type Company = { id: string; name: string; job_roles: { id: string; name: string }[] };
type Item = { id: string; name: string };

const initialState: OnboardingState = {};
const inputClass = "rounded border border-gray-500 bg-transparent p-3";

function LevelSelect({ name, defaultValue }: { name: string; defaultValue: string }) {
  return (
    <select name={name} defaultValue={defaultValue} className={inputClass}>
      <option value="none">None</option>
      <option value="beginner">Beginner</option>
      <option value="intermediate">Intermediate</option>
      <option value="advanced">Advanced</option>
    </select>
  );
}

export default function OnboardingForm({
  companies,
  subjects,
  skills,
}: {
  companies: Company[];
  subjects: Item[];
  skills: Item[];
}) {
  const [state, formAction, pending] = useActionState(completeOnboarding, initialState);
  const [companyId, setCompanyId] = useState("");
  const roles = companies.find((c) => c.id === companyId)?.job_roles ?? [];

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Your target</h2>
        <select
          name="company_id"
          required
          value={companyId}
          onChange={(e) => setCompanyId(e.target.value)}
          className={inputClass}
        >
          <option value="">Choose company</option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>

        <select
          name="role_id"
          required={roles.length > 0}
          disabled={roles.length === 0}
          className={inputClass}
        >
          <option value="">Choose role</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>{r.name}</option>
          ))}
        </select>

        <input
          name="days_left"
          type="number"
          min={1}
          max={365}
          defaultValue={20}
          required
          className={inputClass}
        />
        <p className="-mt-2 text-sm text-gray-400">Days left until your interview or test</p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Your study time</h2>
        <select name="daily_minutes" defaultValue="180" className={inputClass}>
          <option value="60">1 hour per day</option>
          <option value="90">1.5 hours per day</option>
          <option value="120">2 hours per day</option>
          <option value="180">3 hours per day</option>
          <option value="240">4 hours per day</option>
          <option value="300">5 hours per day</option>
        </select>
        <select name="days_per_week" defaultValue="6" className={inputClass}>
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <option key={n} value={n}>{n} day{n > 1 ? "s" : ""} per week</option>
          ))}
        </select>
        <select name="preferred_language" defaultValue="python" className={inputClass}>
          <option value="python">Python</option>
          <option value="java">Java</option>
          <option value="cpp">C++</option>
          <option value="c">C</option>
          <option value="javascript">JavaScript</option>
        </select>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">How strong are you in each subject?</h2>
        {subjects.map((s) => (
          <label key={s.id} className="flex items-center justify-between gap-3">
            <span>{s.name}</span>
            <LevelSelect name={`level_${s.id}`} defaultValue="beginner" />
          </label>
        ))}
      </section>

      {skills.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Your skills</h2>
          {skills.map((s) => (
            <label key={s.id} className="flex items-center justify-between gap-3">
              <span>{s.name}</span>
              <LevelSelect name={`skill_${s.id}`} defaultValue="beginner" />
            </label>
          ))}
        </section>
      )}

      {state.error && <p className="text-red-400">{state.error}</p>}

      <button
        type="submit"
        disabled={pending}
        className="rounded bg-blue-600 p-3 font-semibold text-white disabled:opacity-50"
      >
        {pending ? "Saving..." : "Save and continue"}
      </button>
    </form>
  );
}