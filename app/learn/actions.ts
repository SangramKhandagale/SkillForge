"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f-]{36}$/i;

export type AnswerResult = {
  ok: boolean;
  error?: string;
  correct?: boolean | null;
  correctOptionId?: string;
  explanation?: string;
};

export async function submitAnswer(input: {
  questionId: string;
  optionId?: string | null;
  text?: string;
  hintsUsed: number;
  seconds: number;
}): Promise<AnswerResult> {
  if (!UUID.test(input.questionId)) return { ok: false, error: "Invalid question." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please log in again." };

  const admin = createAdminClient();
  const { data: q } = await admin
    .from("questions")
    .select("id, question_type, status")
    .eq("id", input.questionId)
    .maybeSingle();
  if (!q || q.status !== "published") return { ok: false, error: "Question not available." };

  const seconds = Math.min(3600, Math.max(0, Math.floor(Number(input.seconds) || 0)));
  const hintsUsed = Math.min(10, Math.max(0, Math.floor(Number(input.hintsUsed) || 0)));

  let correct: boolean | null = null;
  let correctOptionId: string | undefined;
  let optionId: string | null = null;
  let text: string | null = null;

  if (q.question_type === "mcq") {
    if (!input.optionId || !UUID.test(input.optionId)) {
      return { ok: false, error: "Pick an option first." };
    }
    const { data: options } = await admin
      .from("mcq_options")
      .select("id, is_correct")
      .eq("question_id", q.id);
    const chosen = options?.find((o) => o.id === input.optionId);
    if (!chosen) return { ok: false, error: "That option does not belong to this question." };
    correct = chosen.is_correct === true;
    correctOptionId = options?.find((o) => o.is_correct)?.id;
    optionId = chosen.id;
  } else {
    text = String(input.text ?? "").trim().slice(0, 4000);
    if (text.length < 10) return { ok: false, error: "Write a little more before submitting." };
  }

  const { data: sol } = await admin
    .from("solutions")
    .select("explanation_md")
    .eq("question_id", q.id)
    .order("is_primary", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error } = await admin.rpc("record_attempt", {
    p_user_id: user.id,
    p_question_id: q.id,
    p_selected_option_id: optionId,
    p_answer_text: text,
    p_is_correct: correct,
    p_hints_used: hintsUsed,
    p_time_seconds: seconds,
  });
  if (error) return { ok: false, error: "Could not save your answer. Try again." };

  return { ok: true, correct, correctOptionId, explanation: sol?.explanation_md ?? "" };
}

export async function reportQuestion(
  questionId: string,
  reason: string
): Promise<{ ok: boolean; error?: string }> {
  if (!UUID.test(questionId)) return { ok: false, error: "Invalid question." };
  const clean = String(reason ?? "").trim().slice(0, 500);
  if (clean.length < 3) return { ok: false, error: "Please say what is wrong." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please log in again." };

  const admin = createAdminClient();
  const { error } = await admin
    .from("question_reports")
    .insert({ question_id: questionId, user_id: user.id, reason: clean });
  return error ? { ok: false, error: "Could not send the report." } : { ok: true };
}