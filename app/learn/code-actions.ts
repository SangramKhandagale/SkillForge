"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { aiEvaluate, mentorHint } from "@/lib/run/ai-eval";
import { outputsMatch } from "@/lib/run/compare";
import type { CodeResponse, TestView } from "@/lib/run/types";
import { allow, BUSY_MESSAGE } from "@/lib/extra/rate-limit";

const UUID = /^[0-9a-f-]{36}$/i;
const LANGS = new Set(["python", "java", "c", "cpp", "sql"]);
const MAX_CODE = 20000;

type TestRow = { id: string; input_data: string; expected_output: string; is_hidden: boolean; sort_order: number };

async function userId(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

async function load(questionId: string, language: string, code: string) {
  if (!UUID.test(questionId)) return { error: "Invalid question." } as const;
  if (!LANGS.has(language)) return { error: "Unsupported language." } as const;
  if (code.trim().length < 3) return { error: "Write some code first." } as const;
  if (code.length > MAX_CODE) return { error: "That code is too long." } as const;

  const admin = createAdminClient();
  const { data: q } = await admin
    .from("questions")
    .select("id, title, body_md, status, question_type")
    .eq("id", questionId)
    .maybeSingle();
  if (!q || q.status !== "published" || q.question_type !== "coding") {
    return { error: "Question not available." } as const;
  }
  const { data: p } = await admin
    .from("coding_problems")
    .select("input_format, output_format, constraints_md, languages")
    .eq("question_id", questionId)
    .maybeSingle();
  if (!p || !(p.languages as string[]).includes(language)) {
    return { error: "That language is not enabled for this question." } as const;
  }
  const { data: tests } = await admin
    .from("test_cases")
    .select("id, input_data, expected_output, is_hidden, sort_order")
    .eq("question_id", questionId)
    .order("sort_order");
  if (!tests || tests.length === 0) return { error: "This question has no test cases yet." } as const;
  return { admin, q, p, tests: tests as TestRow[] } as const;
}

function view(t: TestRow, i: number, passed: boolean, actual: string, error: string | null): TestView {
  return t.is_hidden
    ? { label: `Hidden test ${i + 1}`, hidden: true, passed }
    : { label: `Test ${i + 1}`, hidden: false, passed, input: t.input_data, expected: t.expected_output, actual, error };
}

// Python and SQL: the browser needs the inputs of ALL tests to run them. Expected outputs never leave the server.
export async function getSubmitPack(
  questionId: string,
  language: string
): Promise<{ ok: true; tests: { id: string; input: string }[] } | { ok: false; error: string }> {
  const uid = await userId();
  if (!uid) return { ok: false, error: "Please log in again." };
  if (language !== "python" && language !== "sql") return { ok: false, error: "This language is not run in the browser." };
  const r = await load(questionId, language, "xxx");
  if (r.error) return { ok: false, error: r.error };
  return { ok: true, tests: r.tests.map((t) => ({ id: t.id, input: t.input_data })) };
}

export async function submitBrowserRun(input: {
  questionId: string;
  language: string;
  code: string;
  outputs: { testId: string; output: string; error: string | null }[];
  hintsUsed: number;
  seconds: number;
}): Promise<CodeResponse> {
  const uid = await userId();
  if (!uid) return { ok: false, error: "Please log in again." };
  if (input.language !== "python" && input.language !== "sql") return { ok: false, error: "Unsupported language." };
  const r = await load(input.questionId, input.language, input.code);
  if (r.error) return { ok: false, error: r.error };

  const byId = new Map(input.outputs.map((o) => [o.testId, o]));
  let passed = 0;
  let anyError = false;
  let anyTimeout = false;
  const views: TestView[] = [];
  const rows: Record<string, unknown>[] = [];

  r.tests.forEach((t, i) => {
    const o = byId.get(t.id);
    const actual = String(o?.output ?? "").slice(0, 2000);
    const err = o?.error ? String(o.error).slice(0, 300) : null;
    const ok = !err && outputsMatch(actual, t.expected_output, input.language, input.code);
    if (ok) passed++;
    if (err) anyError = true;
    if (err && /time limit/i.test(err)) anyTimeout = true;
    views.push(view(t, i, ok, actual, err));
    rows.push({ test_case_id: t.id, passed: ok, actual_output: actual, error: err });
  });

  const total = r.tests.length;
  const status = passed === total ? "passed" : anyTimeout ? "timeout" : anyError ? "error" : "failed";
  const { error } = await r.admin.rpc("record_coding", {
    p_user_id: uid,
    p_question_id: input.questionId,
    p_language: input.language,
    p_code: input.code,
    p_evaluator: "code_runner",
    p_status: status,
    p_passed: passed,
    p_total: total,
    p_runtime_ms: null,
    p_error: null,
    p_results: rows,
    p_hints_used: Math.min(10, Math.max(0, Math.floor(input.hintsUsed) || 0)),
    p_seconds: Math.min(7200, Math.max(0, Math.floor(input.seconds) || 0)),
    p_count_mastery: true,
  });
  if (error) return { ok: false, error: "Could not save your submission." };

  return { ok: true, result: { evaluator: "execution", mode: "submit", compiles: true, passed, total, tests: views } };
}

// Java, C and C++: Groq predicts the output from the code and the test INPUTS only.
export async function evaluateWithAi(input: {
  questionId: string;
  language: string;
  code: string;
  mode: "run" | "submit";
  hintsUsed: number;
  seconds: number;
}): Promise<CodeResponse> {
  const uid = await userId();
  if (!uid) return { ok: false, error: "Please log in again." };
  const r = await load(input.questionId, input.language, input.code);
  if (r.error) return { ok: false, error: r.error };
if (!(await allow(uid, "ai_judge", 40, 3600))) return { ok: false, error: BUSY_MESSAGE };
  const used = input.mode === "submit" ? r.tests : r.tests.filter((t) => !t.is_hidden);
  let ai;
  try {
    ai = await aiEvaluate({
      language: input.language,
      title: r.q.title,
      statement: r.q.body_md,
      inputFormat: r.p.input_format,
      outputFormat: r.p.output_format,
      constraints: r.p.constraints_md,
      code: input.code,
      tests: used.map((t) => ({ id: t.id, input: t.input_data })),
    });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "The AI check failed." };
  }

  let passed = 0;
  const views: TestView[] = [];
  const rows: Record<string, unknown>[] = [];
  used.forEach((t, i) => {
    const actual = ai.predicted[t.id] ?? "";
    // pass or fail is decided by OUR comparison, never by the model
    const ok = ai.compiles && outputsMatch(actual, t.expected_output, input.language, input.code);
    if (ok) passed++;
    views.push(view(t, i, ok, actual, null));
    rows.push({ test_case_id: t.id, passed: ok, actual_output: actual.slice(0, 2000), error: null });
  });
  const total = used.length;

  if (input.mode === "submit") {
    const { error } = await r.admin.rpc("record_coding", {
      p_user_id: uid,
      p_question_id: input.questionId,
      p_language: input.language,
      p_code: input.code,
      p_evaluator: "ai",
      p_status: !ai.compiles ? "error" : passed === total ? "passed" : "failed",
      p_passed: passed,
      p_total: total,
      p_runtime_ms: null,
      p_error: ai.compiles ? null : ai.compileError,
      p_results: rows,
      p_hints_used: Math.min(10, Math.max(0, Math.floor(input.hintsUsed) || 0)),
      p_seconds: Math.min(7200, Math.max(0, Math.floor(input.seconds) || 0)),
      p_count_mastery: false, // an AI estimate never changes mastery
    });
    if (error) return { ok: false, error: "Could not save your submission." };
  }

  return {
    ok: true,
    result: {
      evaluator: "ai",
      mode: input.mode,
      compiles: ai.compiles,
      compileError: ai.compileError || undefined,
      passed,
      total,
      tests: views,
      summary: ai.summary || undefined,
    },
  };
}

export async function askMentor(input: {
  questionId: string;
  language: string;
  code: string;
  compileError?: string;
  failures: { input: string; expected: string; actual: string; error: string }[];
}): Promise<{ ok: true; hint: string; concept: string } | { ok: false; error: string }> {
  const uid = await userId();
  if (!uid) return { ok: false, error: "Please log in again." };
  if (!UUID.test(input.questionId) || !LANGS.has(input.language)) return { ok: false, error: "Invalid request." };
if (!(await allow(uid, "mentor", 30, 3600))) return { ok: false, error: BUSY_MESSAGE };
  const admin = createAdminClient();
  const { data: q } = await admin
    .from("questions")
    .select("title, body_md, status")
    .eq("id", input.questionId)
    .maybeSingle();
  if (!q || q.status !== "published") return { ok: false, error: "Question not available." };

  const clip = (s: unknown, n: number) => String(s ?? "").slice(0, n);
  try {
    const res = await mentorHint({
      language: input.language,
      title: q.title,
      statement: q.body_md,
      code: clip(input.code, 8000),
      compileError: input.compileError ? clip(input.compileError, 300) : undefined,
      failures: (input.failures ?? []).slice(0, 3).map((f) => ({
        input: clip(f.input, 300),
        expected: clip(f.expected, 300),
        actual: clip(f.actual, 300),
        error: clip(f.error, 300),
      })),
    });
    return { ok: true, ...res };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "The mentor is unavailable." };
  }
}