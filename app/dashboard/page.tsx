import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { logout } from "../login/actions";

export default function DashboardPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-6">
      <Suspense fallback={<p>Loading your dashboard...</p>}>
        <DashboardContent />
      </Suspense>
    </main>
  );
}

type TaskRow = {
  status: string;
  task_type: string;
  estimated_minutes: number | null;
  sort_order: number;
  topics: { name: string } | null;
};
type DayRow = {
  day_number: number;
  notes: string | null;
  roadmap_tasks: TaskRow[];
};
type PlanResult = {
  left_out?: string[];
  left_out_count?: number;
  spare_days?: number;
  split?: { subject_slug: string; minutes: number; topics: number; days: number }[];
};

async function DashboardContent() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, role")
    .eq("id", user.id)
    .single();

  const { data: roadmap } = await supabase
    .from("roadmaps")
    .select("id, title, start_date, end_date")
    .eq("status", "active")
    .maybeSingle();

  if (!roadmap) redirect("/query");

  const { data: dayData } = await supabase
    .from("roadmap_days")
    .select("day_number, notes, roadmap_tasks(status, task_type, estimated_minutes, sort_order, topics(name))")
    .eq("roadmap_id", roadmap.id)
    .order("day_number");
  const days = (dayData ?? []) as unknown as DayRow[];

  const { data: lastQuery } = await supabase
    .from("student_queries")
    .select("extracted_json")
    .eq("status", "confirmed")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const planResult = (lastQuery?.extracted_json as { plan_result?: PlanResult } | null)?.plan_result;

  const { data: subjectRows } = await supabase.from("subjects").select("slug, name");
  const subjectName = new Map((subjectRows ?? []).map((s) => [s.slug as string, s.name as string]));

  const allTasks = days.flatMap((d) => d.roadmap_tasks);
  const doneTasks = allTasks.filter((t) => t.status === "done").length;
  const percent = allTasks.length ? Math.round((doneTasks / allTasks.length) * 100) : 0;

  return (
    <>
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">
            Hello, {profile?.display_name ?? "student"} 👋
          </h1>
          <p className="text-sm text-gray-400">Role: {profile?.role}</p>
        </div>
        <form action={logout}>
          <button className="rounded border border-gray-500 px-4 py-2">Log out</button>
        </form>
      </header>

      <section className="flex flex-col gap-4 rounded border border-gray-600 p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{roadmap.title}</h2>
            <p className="text-sm text-gray-400">
              {roadmap.start_date}
              {roadmap.end_date ? ` → ${roadmap.end_date}` : ""}
            </p>
          </div>
          <Link href="/query" className="rounded border border-gray-500 px-3 py-1 text-sm">
            New plan
          </Link>
        </div>

        {planResult?.split && planResult.split.length > 0 && (
          <div className="flex flex-wrap gap-2 text-sm">
            {planResult.split.map((s) => (
              <span key={s.subject_slug} className="rounded border border-gray-600 px-2 py-1">
                {subjectName.get(s.subject_slug) ?? s.subject_slug}: {s.days} day{s.days === 1 ? "" : "s"}
              </span>
            ))}
          </div>
        )}

        <div>
          <div className="mb-1 flex justify-between text-sm">
            <span>{doneTasks} of {allTasks.length} tasks done</span>
            <span>{percent}%</span>
          </div>
          <div className="h-3 w-full rounded bg-gray-700">
            <div className="h-3 rounded bg-green-500" style={{ width: `${percent}%` }} />
          </div>
        </div>

        <ul className="flex flex-col gap-2">
          {days.map((d) => {
            const tasks = [...d.roadmap_tasks].sort((a, b) => a.sort_order - b.sort_order);
            const done = tasks.filter((t) => t.status === "done").length;
            return (
              <li key={d.day_number} className="rounded border border-gray-700 p-3">
                <details>
                  <summary className="flex cursor-pointer justify-between gap-3">
                    <span>
                      Day {d.day_number}
                      {d.notes ? `: ${d.notes}` : ""}
                    </span>
                    <span className="text-gray-400">{done}/{tasks.length}</span>
                  </summary>
                  <ul className="mt-2 flex flex-col gap-1 text-sm text-gray-300">
                    {tasks.map((t, i) => (
                      <li key={i} className="flex justify-between gap-3">
                        <span>{t.topics?.name ?? "Revision and self-test"}</span>
                        <span className="text-gray-500">{t.estimated_minutes ?? "?"} min</span>
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            );
          })}
        </ul>

        {planResult && (planResult.left_out_count ?? 0) > 0 && (
          <details className="text-sm text-yellow-400">
            <summary className="cursor-pointer">
              {planResult.left_out_count} topics did not fit in your time
            </summary>
            <p className="mt-1 text-gray-400">
              We kept the most important ones first. With more days or hours, these would be added:
            </p>
            <ul className="mt-1 list-disc pl-5 text-gray-400">
              {(planResult.left_out ?? []).slice(0, 30).map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </details>
        )}
        {planResult && (planResult.spare_days ?? 0) > 0 && (
          <p className="text-sm text-gray-400">
            You have {planResult.spare_days} spare day(s). Use them to revise, or make a new plan with more topics.
          </p>
        )}
      </section>
    </>
  );
}