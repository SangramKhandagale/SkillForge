"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildPlan, type Candidate, type Emphasis, type Level, type Prereq } from "@/lib/plan/planner";
import { writeDayTitles } from "@/lib/plan/titles";
import { SUBJECT_SET } from "@/lib/query/subjects";
import { todayStr } from "@/lib/extra/time";
import { allow, BUSY_MESSAGE } from "@/lib/extra/rate-limit";

export type ReplanState = { error?: string };

const LEVELS: Level[] = ["fresher", "junior", "mid", "senior", "unknown"];
const pad = (n: number) => String(n).padStart(4, "0");

type TaskRow = { id: string; status: string; task_type: string; topic_id: string | null; sort_order: number };
type DayRow = { day_number: number; roadmap_tasks: TaskRow[] };
type MasteryRow = { topic_id: string; mastery_score: number | string; attempts_count: number; next_review_at: string | null };
type TopicRow = {
  id: string;
  slug: string;
  name: string;
  commonness: Candidate["commonness"];
  difficulty: Candidate["difficulty"];
  estimated_minutes: number | null;
  subjects: { slug: string } | { slug: string }[] | null;
};

export async function replanMyPlan(
  _prev: ReplanState,
  _formData: FormData
): Promise<ReplanState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (!(await allow(user.id, "replan", 10, 3600))) return { error: BUSY_MESSAGE };

  const admin = createAdminClient();

  const { data: rm } = await admin
    .from("roadmaps")
    .select("id, goal_id")
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();
  if (!rm) return { error: "You have no active plan. Make a new one first." };

  const { data: goal } = rm.goal_id
    ? await admin.from("student_goals").select("target_date, query_id").eq("id", rm.goal_id).maybeSingle()
    : { data: null };
  if (!goal?.target_date) return { error: "This plan has no target date. Please make a new plan." };

 const today = todayStr();
  const daysLeft = Math.round((Date.parse(goal.target_date) - Date.parse(today)) / 86400000);
  if (daysLeft < 1) {
    return { error: "Your target date is here or has passed. Start a new plan with more days." };
  }

  const { data: pref } = await admin
    .from("student_preferences")
    .select("daily_minutes")
    .eq("user_id", user.id)
    .maybeSingle();
  const dailyMinutes = Number(pref?.daily_minutes) || 180;

  // level and emphasis come from the original query
  let level: Level = "unknown";
  let emphasis: Record<string, Emphasis> = {};
  let queryJson: Record<string, unknown> | null = null;
  if (goal.query_id) {
    const { data: q } = await admin
      .from("student_queries")
      .select("extracted_json")
      .eq("id", goal.query_id)
      .maybeSingle();
    queryJson = (q?.extracted_json ?? null) as Record<string, unknown> | null;
    if (queryJson && LEVELS.includes(queryJson.level as Level)) level = queryJson.level as Level;
    const em = queryJson?.emphasis;
    if (em && typeof em === "object" && !Array.isArray(em)) {
      for (const [k, v] of Object.entries(em as Record<string, unknown>)) {
        if (SUBJECT_SET.has(k) && (v === "low" || v === "high")) emphasis[k] = v;
      }
    }
  }

  // what is done, what is pending, and in what order it was planned
  const { data: dayData } = await admin
    .from("roadmap_days")
    .select("day_number, roadmap_tasks(id, status, task_type, topic_id, sort_order)")
    .eq("roadmap_id", rm.id);
  const days = (dayData ?? []) as unknown as DayRow[];

  const orderKey = new Map<string, string>();
  const doneTopics = new Set<string>();
  const pendingTopics = new Set<string>();
  for (const d of days) {
    for (const t of d.roadmap_tasks) {
      if (!t.topic_id) continue;
      const key = `${pad(d.day_number)}.${pad(t.sort_order)}`;
      if (!orderKey.has(t.topic_id) || key < orderKey.get(t.topic_id)!) orderKey.set(t.topic_id, key);
      if (t.status === "done") doneTopics.add(t.topic_id);
      else pendingTopics.add(t.topic_id);
    }
  }
  for (const id of doneTopics) pendingTopics.delete(id);

  const { data: mData } = await admin
    .from("topic_mastery")
    .select("topic_id, mastery_score, attempts_count, next_review_at")
    .eq("user_id", user.id);
  const mastery = new Map(((mData ?? []) as MasteryRow[]).map((m) => [m.topic_id, m]));
  const score = (id: string) => Number(mastery.get(id)?.mastery_score ?? 0);
  const attempts = (id: string) => mastery.get(id)?.attempts_count ?? 0;

  const isMastered = (id: string) => attempts(id) >= 3 && score(id) >= 80;
  const isWeak = (id: string) => attempts(id) >= 2 && score(id) < 60;
  const isDue = (id: string) => {
    const when = mastery.get(id)?.next_review_at;
    return !!when && Date.parse(when) <= Date.now();
  };

  const pending = [...pendingTopics].filter((id) => !isMastered(id));
  const skippedMastered = pendingTopics.size - pending.length;
  const revisit = [...doneTopics]
    .filter((id) => isWeak(id) || isDue(id))
    .sort((a, b) => score(a) - score(b))
    .slice(0, 15);

  const ids = [...new Set([...pending, ...revisit])];
  if (ids.length === 0) {
    return { error: "Nothing left to plan. You have finished or mastered everything. Great job!" };
  }

  const { data: tData, error: tError } = await admin
    .from("topics")
    .select("id, slug, name, commonness, difficulty, estimated_minutes, subjects(slug)")
    .in("id", ids);
  if (tError) return { error: `Could not load topics: ${tError.message}` };

  const revisitSet = new Set(revisit);
  const candidates: Candidate[] = ((tData ?? []) as unknown as TopicRow[]).map((t) => {
    const subj = Array.isArray(t.subjects) ? t.subjects[0]?.slug : t.subjects?.slug;
    const isRevisit = revisitSet.has(t.id);
    const est = t.estimated_minutes ?? 30;
    return {
      topic_id: t.id,
      topic_slug: t.slug,
      topic_name: t.name,
      subject_slug: subj ?? "other",
      commonness: t.commonness,
      difficulty: t.difficulty,
      // a revisit is a short refresher
      estimated_minutes: isRevisit ? Math.min(30, Math.max(10, Math.ceil(est / 2))) : est,
      score: isRevisit ? 100 : 60,
      order_key: orderKey.get(t.id) ?? "9999.9999",
      subject_named: true,
    };
  });

  const { data: pre, error: preError } = await admin.rpc("get_plan_prereqs", { p_topic_ids: ids });
  if (preError) return { error: `Could not load prerequisites: ${preError.message}` };

  const plan = buildPlan({
    candidates,
    prereqs: (pre ?? []) as Prereq[],
    daysLeft,
    dailyMinutes,
    level,
    emphasis,
  });
  if (plan.days.length === 0) {
    return { error: "Your time is too short to fit any topic. Try a later target date." };
  }

  for (const d of plan.days) {
    for (const t of d.tasks) {
      if (t.topic_id && revisitSet.has(t.topic_id)) t.type = "revision";
    }
  }

  const titles = await writeDayTitles(
    plan.days.map((d) => ({ day: d.day, topics: d.tasks.map((t) => t.topic_name) }))
  );
  const pDays = plan.days.map((d) => {
    const t = titles.get(d.day);
    const fallback = d.tasks.slice(0, 2).map((x) => x.topic_name).join(", ");
    const title = t?.title || fallback || `Day ${d.day}`;
    return {
      day: d.day,
      notes: t?.note ? `${title}. ${t.note}` : title,
      tasks: d.tasks.map((x) => ({ type: x.type, topic_id: x.topic_id, minutes: x.minutes })),
    };
  });

  const { error: saveError } = await admin.rpc("replan_roadmap", { p_user_id: user.id, p_days: pDays });
  if (saveError) return { error: `Could not save your new plan: ${saveError.message}` };

  // keep the dashboard chips and "did not fit" list in sync
  if (goal.query_id && queryJson) {
    await admin
      .from("student_queries")
      .update({
        extracted_json: {
          ...queryJson,
          plan_result: {
            left_out: plan.leftOut.slice(0, 100).map((l) => l.topic_name),
            left_out_count: plan.leftOut.length,
            spare_days: plan.spareDays,
            split: plan.split,
            replan: { revisits: revisit.length, skipped_mastered: skippedMastered },
          },
        },
      })
      .eq("id", goal.query_id);
  }

  redirect("/dashboard");
}