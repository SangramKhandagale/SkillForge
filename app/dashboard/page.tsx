import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { logout } from "../login/actions";
import PlanView, { type PlanDayView } from "./plan-view";
import ReplanButton from "./replan-button";
import { todayStr as getToday } from "@/lib/extra/time";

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
  plan_date: string | null;
  notes: string | null;
  roadmap_tasks: TaskRow[];
};
type MasteryRow = {
  mastery_score: number | string;
  attempts_count: number;
  next_review_at: string | null;
  topics: { name: string; slug: string } | null;
};
type PlanResult = {
  left_out?: string[];
  left_out_count?: number;
  spare_days?: number;
  split?: { subject_slug: string; minutes: number; topics: number; days: number }[];
  replan?: { revisits: number; skipped_mastered: number };
};

async function DashboardContent() {
  // Opt this component into request-time rendering so Date.now() / new Date() are allowed
  await connection();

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

  const [{ data: dayData }, { data: lastQuery }, { data: subjectRows }, { data: masteryData }] =
    await Promise.all([
      supabase
        .from("roadmap_days")
        .select("day_number, plan_date, notes, roadmap_tasks(id, status, task_type, estimated_minutes, sort_order, topics(name, slug))")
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
      supabase
        .from("topic_mastery")
        .select("mastery_score, attempts_count, next_review_at, topics(name, slug)"),
    ]);

  const days = (dayData ?? []) as unknown as DayRow[];
  const mastery = (masteryData ?? []) as unknown as MasteryRow[];
  const planResult = (lastQuery?.extracted_json as { plan_result?: PlanResult } | null)?.plan_result;
  const subjectName = new Map((subjectRows ?? []).map((s) => [s.slug as string, s.name as string]));

  // "today" uses the UTC date, the same clock the database used when it planned the days
const todayStr = getToday();
  const nowMs = Date.now();
  const todayDay = days.find((d) => d.plan_date === todayStr) ?? null;
  const behind = days
    .filter((d) => d.plan_date && d.plan_date < todayStr)
    .flatMap((d) => d.roadmap_tasks)
    .filter((t) => t.status !== "done").length;

  const dueReviews = mastery
    .filter((m) => m.topics && m.next_review_at && Date.parse(m.next_review_at) <= nowMs)
    .sort((a, b) => Number(a.mastery_score) - Number(b.mastery_score))
    .slice(0, 5);
  const weak = mastery
    .filter((m) => m.topics && m.attempts_count >= 2 && Number(m.mastery_score) < 60)
    .sort((a, b) => Number(a.mastery_score) - Number(b.mastery_score))
    .slice(0, 5);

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

  const todayTasks = todayDay
    ? [...todayDay.roadmap_tasks].sort((a, b) => a.sort_order - b.sort_order)
    : [];

  return (
    <>
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">
            Hello, {profile?.display_name ?? "student"} 👋
          </h1>
          <p className="text-sm text-gray-400">Role: {profile?.role}</p>
        </div>
        <div className="flex items-center gap-3">
  <Link href="/practice" className="rounded border border-blue-500 px-4 py-2 text-blue-300">Practice</Link>
  <form action={logout}>
    <button className="rounded border border-gray-500 px-4 py-2">Log out</button>
  </form>
</div>
      </header>

      <section className="flex flex-col gap-3 rounded border border-blue-700 p-5">
        <h2 className="text-lg font-semibold">Today</h2>

        {todayDay ? (
          <>
            <p className="text-sm text-gray-400">
              Day {todayDay.day_number}
              {todayDay.notes ? `: ${todayDay.notes}` : ""}
            </p>
            <ul className="flex flex-col gap-1 text-sm">
              {todayTasks.map((t) => (
                <li key={t.id} className="flex justify-between gap-3">
                  {t.topics ? (
                    <Link href={`/learn/${t.topics.slug}`} className="text-blue-300 hover:underline">
                      {t.task_type === "revision" ? "Revise: " : ""}
                      {t.topics.name}
                    </Link>
                  ) : (
                    <span>Revision and self-test</span>
                  )}
                  <span className="text-gray-500">{t.estimated_minutes ?? "?"} min</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-sm text-gray-400">
            No study day is scheduled for today. Your plan runs {roadmap.start_date}
            {roadmap.end_date ? ` → ${roadmap.end_date}` : ""}.
          </p>
        )}

        {behind > 0 && (
          <p className="text-sm text-yellow-400">
            You are behind by {behind} task{behind === 1 ? "" : "s"}. Re-planning spreads them over your remaining days.
          </p>
        )}

        {dueReviews.length > 0 && (
          <div className="text-sm">
            <p className="font-medium">Due for review</p>
            <ul className="mt-1 list-disc pl-5 text-gray-300">
              {dueReviews.map((m) => (
                <li key={m.topics!.slug}>
                  <Link href={`/learn/${m.topics!.slug}`} className="text-blue-300 hover:underline">
                    {m.topics!.name}
                  </Link>{" "}
                  <span className="text-gray-500">({Math.round(Number(m.mastery_score))}%)</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {weak.length > 0 && (
          <div className="text-sm">
            <p className="font-medium">Needs more practice</p>
            <ul className="mt-1 list-disc pl-5 text-gray-300">
              {weak.map((m) => (
                <li key={m.topics!.slug}>
                  <Link href={`/learn/${m.topics!.slug}`} className="text-blue-300 hover:underline">
                    {m.topics!.name}
                  </Link>{" "}
                  <span className="text-gray-500">({Math.round(Number(m.mastery_score))}%)</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <ReplanButton />
        <p className="text-xs text-gray-500">
          Re-plan keeps your target date, skips topics you have mastered, and brings weak or due topics back as short revisions.
        </p>
      </section>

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

        {planResult?.replan && (
          <p className="text-sm text-gray-400">
            Last re-plan: {planResult.replan.revisits} revision topic(s) added,{" "}
            {planResult.replan.skipped_mastered} mastered topic(s) skipped.
          </p>
        )}

        <PlanView days={dayViews} todayDay={todayDay?.day_number ?? null} />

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