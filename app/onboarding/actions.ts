"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type OnboardingState = { error?: string };

const LEVELS = ["none", "beginner", "intermediate", "advanced"];

export async function completeOnboarding(
  _prev: OnboardingState,
  formData: FormData
): Promise<OnboardingState> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const companyId = String(formData.get("company_id") ?? "");
  const roleId = String(formData.get("role_id") ?? "") || null;
  const daysLeft = Number(formData.get("days_left"));
  const dailyMinutes = Number(formData.get("daily_minutes"));
  const daysPerWeek = Number(formData.get("days_per_week"));
  const language = String(formData.get("preferred_language") ?? "") || null;

  if (!companyId) return { error: "Please choose a company." };
  if (!Number.isInteger(daysLeft) || daysLeft < 1 || daysLeft > 365) {
    return { error: "Days left must be between 1 and 365." };
  }
  if (!Number.isInteger(dailyMinutes) || dailyMinutes < 15) {
    return { error: "Please choose your daily study time." };
  }
  if (!Number.isInteger(daysPerWeek) || daysPerWeek < 1 || daysPerWeek > 7) {
    return { error: "Days per week must be between 1 and 7." };
  }

  // collect subject levels and skill levels from the form
  const subjectLevels: { subject_id: string; level: string }[] = [];
  const skillLevels: { skill_id: string; level: string }[] = [];

  for (const [key, value] of formData.entries()) {
    const level = String(value);
    if (!LEVELS.includes(level)) continue;
    if (key.startsWith("level_")) {
      subjectLevels.push({ subject_id: key.slice(6), level });
    } else if (key.startsWith("skill_")) {
      skillLevels.push({ skill_id: key.slice(6), level });
    }
  }

  // 1) goal (retire any older active goal first, so a retry never gets stuck)
  await supabase
    .from("student_goals")
    .update({ status: "abandoned" })
    .eq("user_id", user.id)
    .eq("status", "active");

  const targetDate = new Date(Date.now() + daysLeft * 86400000)
    .toISOString()
    .slice(0, 10);

  const { error: goalError } = await supabase.from("student_goals").insert({
    user_id: user.id,
    company_id: companyId,
    role_id: roleId,
    target_date: targetDate,
  });
  if (goalError) return { error: `Could not save your goal: ${goalError.message}` };

  // 2) preferences
  const { error: prefError } = await supabase.from("student_preferences").upsert(
    {
      user_id: user.id,
      daily_minutes: dailyMinutes,
      days_per_week: daysPerWeek,
      preferred_language: language,
    },
    { onConflict: "user_id" }
  );
  if (prefError) return { error: `Could not save preferences: ${prefError.message}` };

  // 3) subject levels
  if (subjectLevels.length) {
    const { error } = await supabase.from("student_subject_levels").upsert(
      subjectLevels.map((s) => ({ user_id: user.id, ...s })),
      { onConflict: "user_id,subject_id" }
    );
    if (error) return { error: `Could not save subject levels: ${error.message}` };
  }

  // 4) skill levels
  if (skillLevels.length) {
    const { error } = await supabase.from("student_skills").upsert(
      skillLevels.map((s) => ({ user_id: user.id, ...s })),
      { onConflict: "user_id,skill_id" }
    );
    if (error) return { error: `Could not save skills: ${error.message}` };
  }

  // 5) done
  const { error: profileError } = await supabase
    .from("profiles")
    .update({ onboarding_completed: true })
    .eq("id", user.id);
  if (profileError) return { error: `Could not finish: ${profileError.message}` };

  redirect("/dashboard");
}