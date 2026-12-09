import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { logout } from "../login/actions";
import PlanView, { type PlanDayView } from "./plan-view";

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
  id: string;
  status: string;
  task_type: string;
  estimated_minutes: number | null;
  sort_order: number;
  topics: { name: string; slug: string } | null;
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

  const [{ data: dayData }, { data: lastQuery }, { data: subjectRows }] = await Promise.all([
    supabase
      .from("roadmap_days")
      .select("day_number, notes, roadmap_tasks(id, status, task_type, estimated_minutes, sort_order, topics(name,slug))")
      .eq("roadmap_id", roadmap.id)
      .order("day_number"),
    supabase
      .from("student_queries")
      .select("extracted_json")
      .eq("status", "confirmed")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("subjects").select("slug, name"),
  ]);

  const days = (dayData ?? []) as unknown as DayRow[];
  const planResult = (lastQuery?.extracted_json as { plan_result?: PlanResult } | null)?.plan_result;
  const subjectName = new Map((subjectRows ?? []).map((s) => [s.slug as string, s.name as string]));

  const dayViews: PlanDayView[] = days.map((d) => ({
    day_number: d.day_number,
    notes: d.notes,
    tasks: [...d.roadmap_tasks]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((t) => ({
        id: t.id,
        status: t.status,
        name: t.topics?.name ?? null,
        slug: t.topics?.slug ?? null,
        minutes: t.estimated_minutes,
      })),
  }));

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

        <PlanView days={dayViews} />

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