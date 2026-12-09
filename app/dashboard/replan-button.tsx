"use client";

import { useActionState } from "react";
import { replanMyPlan, type ReplanState } from "./replan-actions";

const initial: ReplanState = {};

export default function ReplanButton() {
  const [state, action, pending] = useActionState(replanMyPlan, initial);
  return (
    <form action={action} className="flex flex-col items-start gap-1">
      <button
        type="submit"
        disabled={pending}
        className="rounded bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending ? "Re-planning..." : "Re-plan from today"}
      </button>
      {state.error && <p className="text-xs text-red-400">{state.error}</p>}
    </form>
  );
}