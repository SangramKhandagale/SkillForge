"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { toggleTask } from "./task-actions";

export type PlanTask = {
  id: string;
  status: string;
  name: string | null;
  slug: string | null;
  minutes: number | null;
};
export type PlanDayView = {
  day_number: number;
  notes: string | null;
  tasks: PlanTask[];
};

export default function PlanView({ days, todayDay }: { days: PlanDayView[]; todayDay?: number | null }) {
  const [status, setStatus] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const d of days) for (const t of d.tasks) init[t.id] = t.status;
    return init;
  });
  const [failed, setFailed] = useState(false);
  const [, startTransition] = useTransition();

  const all = days.flatMap((d) => d.tasks);
  const done = all.filter((t) => status[t.id] === "done").length;
  const percent = all.length ? Math.round((done / all.length) * 100) : 0;

  function onToggle(id: string) {
    const prev = status[id];
    const next = prev === "done" ? "pending" : "done";
    setFailed(false);
    setStatus((s) => ({ ...s, [id]: next }));
    startTransition(async () => {
      const res = await toggleTask(id, next);
      if (!res.ok) {
        setStatus((s) => ({ ...s, [id]: prev }));
        setFailed(true);
      }
    });
  }

  return (
    <>
      <div>
        <div className="mb-1 flex justify-between text-sm">
          <span>{done} of {all.length} tasks done</span>
          <span>{percent}%</span>
        </div>
        <div className="h-3 w-full rounded bg-gray-700">
          <div className="h-3 rounded bg-green-500" style={{ width: `${percent}%` }} />
        </div>
        {failed && <p className="mt-1 text-sm text-red-400">Could not save that change. Try again.</p>}
      </div>

      <ul className="flex flex-col gap-2">
        {days.map((d) => {
          const dayDone = d.tasks.filter((t) => status[t.id] === "done").length;
          return (
            <li key={d.day_number} className="rounded border border-gray-700 p-3">
            <details open={d.day_number === todayDay}>
                <summary className="flex cursor-pointer justify-between gap-3">
                  <span>
                    Day {d.day_number}
                    {d.notes ? `: ${d.notes}` : ""}
                  </span>
                  <span className="text-gray-400">{dayDone}/{d.tasks.length}</span>
                </summary>
                <ul className="mt-2 flex flex-col gap-1 text-sm text-gray-300">
                  {d.tasks.map((t) => {
                    const isDone = status[t.id] === "done";
                    return (
                      <li key={t.id} className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onToggle(t.id)}
                            aria-label={isDone ? "Mark as not done" : "Mark as done"}
                            className={`h-5 w-5 shrink-0 rounded border ${isDone ? "border-green-500 bg-green-500" : "border-gray-500"}`}
                          />
                          {t.slug ? (
                            <Link
                              href={`/learn/${t.slug}`}
                              className={`underline-offset-2 hover:underline ${isDone ? "text-gray-500 line-through" : "text-blue-300"}`}
                            >
                              {t.name}
                            </Link>
                          ) : (
                            <span className={isDone ? "text-gray-500 line-through" : ""}>
                              {t.name ?? "Revision and self-test"}
                            </span>
                          )}
                        </div>
                        <span className="text-gray-500">{t.minutes ?? "?"} min</span>
                      </li>
                    );
                  })}
                </ul>
              </details>
            </li>
          );
        })}
      </ul>
    </>
  );
}