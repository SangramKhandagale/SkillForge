"use client";

import { useActionState } from "react";
import { runQuery, type QueryState } from "./actions";
import { buildMyPlan, type PlanState } from "./plan-actions";

const initialState: QueryState = {};
const initialPlanState: PlanState = {};
const inputClass = "rounded border border-gray-500 bg-transparent p-3";

export default function QueryForm() {
  const [state, formAction, pending] = useActionState(runQuery, initialState);
  const [planState, planAction, planPending] = useActionState(buildMyPlan, initialPlanState);

  return (
    <div className="flex flex-col gap-6">
      <form action={formAction} className="flex flex-col gap-4">
        <textarea
          name="query"
          rows={6}
          required
          maxLength={6000}
          placeholder="Tell us what you are preparing for. Example: Fresher backend developer. Need Python, SQL, OOP, data structures and REST APIs."
          className={inputClass}
        />
        <div className="flex gap-3">
          <label className="flex flex-1 flex-col gap-1 text-sm">
            Days left
            <input name="days_left" type="number" min={1} max={365} defaultValue={20} required className={inputClass} />
          </label>
          <label className="flex flex-1 flex-col gap-1 text-sm">
            Daily study time
            <select name="daily_minutes" defaultValue="180" className={inputClass}>
              <option value="60">1 hour</option>
              <option value="120">2 hours</option>
              <option value="180">3 hours</option>
              <option value="240">4 hours</option>
              <option value="300">5 hours</option>
            </select>
          </label>
        </div>
        <button
          type="submit"
          disabled={pending}
          className="rounded bg-blue-600 p-3 font-semibold text-white disabled:opacity-50"
        >
          {pending ? "Understanding your query..." : "Find my syllabus"}
        </button>
      </form>

      {state.error && <p className="text-red-400">{state.error}</p>}

      {state.extracted && (
        <section className="rounded border border-gray-600 p-4 text-sm">
          <h2 className="mb-2 text-lg font-semibold">What we understood</h2>
          <p>Role: {state.extracted.role_type ?? "not mentioned"}</p>
          <p>Level: {state.extracted.level}</p>
          <p>Company: {state.extracted.company ?? "not mentioned"}</p>
          {state.extracted.rounds.length > 0 && <p>Rounds: {state.extracted.rounds.join(", ")}</p>}
        {Object.keys(state.extracted.emphasis).length > 0 && (
  <p>Focus: {Object.entries(state.extracted.emphasis).map(([s, v]) => `${s} (${v === "high" ? "more" : "less"})`).join(", ")}</p>
)}
        </section>
      )}

      {state.results && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">What we found</h2>
          <p className="text-sm text-gray-400">
            This is a short preview. Your plan will use every matching topic.
          </p>
          {state.results.map((r) => (
            <div key={r.term} className="rounded border border-gray-700 p-3">
              <p className="font-medium">{r.term}</p>
                           {r.subject && (
                <p className="text-sm text-green-400">
                  Whole subject: {r.subject.name} ({r.subject.topics} topics). Your plan will use the most important ones first.
                </p>
              )}
              {r.matches.length === 0 && !r.subject ? (
                <p className="text-sm text-yellow-400">No material yet. We have noted this.</p>
              ) : (
                <ul className="mt-1 text-sm text-gray-300">
                  {r.matches.map((m) => (
                    <li key={m.topic_slug}>
                      {m.topic_name}{" "}
                      <span className="text-gray-500">({m.subject_slug}, {m.match_type})</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </section>
      )}

      {state.queryId && state.results && (
        <form action={planAction} className="flex flex-col gap-3">
          <input type="hidden" name="query_id" value={state.queryId} />
          <button
            type="submit"
            disabled={planPending}
            className="rounded bg-green-600 p-3 font-semibold text-white disabled:opacity-50"
          >
            {planPending ? "Building your plan..." : "Build my plan"}
          </button>
          {planState.error && <p className="text-red-400">{planState.error}</p>}
        </form>
      )}
    </div>
  );
}