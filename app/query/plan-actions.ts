"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildPlan, type Candidate, type Emphasis, type Level, type Prereq } from "@/lib/plan/planner";
import { writeDayTitles } from "@/lib/plan/titles";
import { SUBJECT_SET } from "@/lib/query/subjects";
import { allow, BUSY_MESSAGE } from "@/lib/extra/rate-limit";

export type PlanState = { error?: string };

const LEVELS: Level[] = ["fresher", "junior", "mid", "senior", "unknown"];

export async function buildMyPlan(
  _prev: PlanState,
  formData: FormData
): Promise<PlanState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
if (!(await allow(user.id, "plan", 10, 3600))) return { error: BUSY_MESSAGE };
  const queryId = String(formData.get("query_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(queryId)) return { error: "Invalid request." };

  const admin = createAdminClient();

  // never trust the browser: re-read the saved query and check it is the student's own
  const { data: q } = await admin
    .from("student_queries")
    .select("id, user_id, status, extracted_json")
    .eq("id", queryId)
    .maybeSingle();
  if (!q || q.user_id !== user.id) return { error: "We could not find that query." };
  if (q.status !== "matched" && q.status !== "confirmed") {
    return { error: "This query is not ready yet. Please run it again." };
  }

  const ex = (q.extracted_json ?? {}) as Record<string, unknown>;
  const strings = (v: unknown) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  const terms = [...new Set([...strings(ex.terms), ...strings(ex.rounds)])];
  const level: Level = LEVELS.includes(ex.level as Level) ? (ex.level as Level) : "unknown";
  const planInput = (ex.plan ?? {}) as { daysLeft?: number; dailyMinutes?: number };
  const daysLeft = Number(planInput.daysLeft);
  const dailyMinutes = Number(planInput.dailyMinutes);

  // emphasis: only real subject slugs and only low/high survive
  const emphasis: Record<string, Emphasis> = {};
  if (ex.emphasis && typeof ex.emphasis === "object" && !Array.isArray(ex.emphasis)) {
    for (const [k, v] of Object.entries(ex.emphasis as Record<string, unknown>)) {
      if (SUBJECT_SET.has(k) && (v === "low" || v === "high")) emphasis[k] = v;
    }
  }
  // company-type weights only apply to subjects already in the plan (they never add subjects)
  const typeEmphasis: Record<string, Emphasis> = {};
  if (ex.type_emphasis && typeof ex.type_emphasis === "object" && !Array.isArray(ex.type_emphasis)) {
    for (const [k, v] of Object.entries(ex.type_emphasis as Record<string, unknown>)) {
      if (SUBJECT_SET.has(k) && (v === "low" || v === "high")) typeEmphasis[k] = v;
    }
  }
  if (terms.length === 0 || !Number.isInteger(daysLeft) || !Number.isInteger(dailyMinutes)) {
    return { error: "Your query is missing details. Please run it again." };
  }

  const includeDrafts = process.env.INCLUDE_DRAFT_CONTENT === "true";

  const { data: cands, error: candError } = await admin.rpc("get_plan_topics", {
    p_terms:  [...new Set([...terms, ...Object.keys(emphasis)])],
    p_include_drafts: includeDrafts,
  });
  if (candError) return { error: `Could not load topics: ${candError.message}` };
  if (!cands || cands.length === 0) {
    return { error: "We have no material for these topics yet. We have noted it." };
  }

  const candidates = cands as Candidate[];
  const { data: pre, error: preError } = await admin.rpc("get_plan_prereqs", {
    p_topic_ids: candidates.map((c) => c.topic_id),
  });
  if (preError) return { error: `Could not load prerequisites: ${preError.message}` };

  const plan = buildPlan({
    candidates,
    prereqs: (pre ?? []) as Prereq[],
    daysLeft,
    dailyMinutes,
    level,
       emphasis: { ...typeEmphasis, ...emphasis },
  });
  if (plan.days.length === 0) {
    return { error: "Your time is too short to fit any topic. Try more days or more hours." };
  }

  // Groq writes wording only. If it fails, we use plain titles.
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

  const role = typeof ex.role_type === "string" && ex.role_type ? ex.role_type : null;
  const { error: saveError } = await admin.rpc("save_roadmap", {
    p_user_id: user.id,
    p_query_id: q.id,
    p_title: role ? `${role} prep plan` : "My prep plan",
    p_days_left: daysLeft,
    p_daily_minutes: dailyMinutes,
    p_days: pDays,
  });
  if (saveError) return { error: `Could not save your plan: ${saveError.message}` };

  await admin
    .from("student_queries")
    .update({
      status: "confirmed",
      extracted_json: {
        ...ex,
        plan_result: {
          left_out: plan.leftOut.slice(0, 100).map((l) => l.topic_name),
          left_out_count: plan.leftOut.length,
          spare_days: plan.spareDays,
          split: plan.split,
        },
      },
    })
    .eq("id", q.id);

  redirect("/dashboard");
}