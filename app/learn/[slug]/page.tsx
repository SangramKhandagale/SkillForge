import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Md from "./md";
import Practice,{type PracticeQuestion} from "./practise";
import CodePractice,{type CodeQuestion} from "./code-practise";

export default function LearnPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-6">
      <Suspense fallback={<p>Loading...</p>}>
        <LearnContent params={params} />
      </Suspense>
    </main>
  );
}

type QRow = {
  id: string;
  question_type: string;
  title: string;
  body_md: string;
  difficulty: string;
  is_verified: boolean;
  mcq_options: { id: string; option_text: string; sort_order: number }[];
  hints: { hint_order: number; body_md: string }[];
};
type CRow = {
  id: string;
  title: string;
  body_md: string;
  difficulty: string;
  is_verified: boolean;
  hints: { hint_order: number; body_md: string }[];
};
type ProblemRow = {
  question_id: string;
  input_format: string | null;
  output_format: string | null;
  constraints_md: string | null;
  setup_sql: string | null;
  languages: string[];
};
type TestRow = { id: string; question_id: string; input_data: string; expected_output: string };

const DIFF_RANK: Record<string, number> = { easy: 0, medium: 1, hard: 2 };

async function LearnContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: topic } = await supabase
    .from("topics")
    .select("id, name, description")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (!topic) notFound();

  const [{ data: concept }, { data: qData }, { data: cData }] = await Promise.all([
    supabase
      .from("concepts")
      .select("title, content_md")
      .eq("topic_id", topic.id)
      .eq("status", "published")
      .order("sort_order")
      .limit(1)
      .maybeSingle(),
    supabase
      .from("questions")
      .select("id, question_type, title, body_md, difficulty, is_verified, mcq_options(id, option_text, sort_order), hints(hint_order, body_md)")
      .eq("topic_id", topic.id)
      .eq("status", "published")
      .neq("question_type", "coding"),
    supabase
      .from("questions")
      .select("id, title, body_md, difficulty, is_verified, hints(hint_order, body_md)")
      .eq("topic_id", topic.id)
      .eq("status", "published")
      .eq("question_type", "coding"),
  ]);

  const questions: PracticeQuestion[] = ((qData ?? []) as unknown as QRow[])
    .sort((a, b) => (DIFF_RANK[a.difficulty] ?? 9) - (DIFF_RANK[b.difficulty] ?? 9))
    .map((q) => ({
      id: q.id,
      type: q.question_type,
      title: q.title,
      body: q.body_md,
      difficulty: q.difficulty,
      verified: q.is_verified,
      options: [...q.mcq_options].sort((a, b) => a.sort_order - b.sort_order).map((o) => ({ id: o.id, text: o.option_text })),
      hints: [...q.hints].sort((a, b) => a.hint_order - b.hint_order).map((h) => h.body_md),
    }));

  // coding questions: only VISIBLE test cases are sent to the browser
  const codingRows = (cData ?? []) as unknown as CRow[];
  let codeQuestions: CodeQuestion[] = [];
  if (codingRows.length > 0) {
    const ids = codingRows.map((c) => c.id);
    const [{ data: pData }, { data: tData }] = await Promise.all([
      supabase
        .from("coding_problems")
        .select("question_id, input_format, output_format, constraints_md, setup_sql, languages")
        .in("question_id", ids),
      supabase
        .from("test_cases")
        .select("id, question_id, input_data, expected_output, sort_order")
        .in("question_id", ids)
        .eq("is_hidden", false)
        .order("sort_order"),
    ]);
    const problems = new Map(((pData ?? []) as ProblemRow[]).map((p) => [p.question_id, p]));
    const tests = (tData ?? []) as TestRow[];
    codeQuestions = codingRows
      .filter((c) => problems.has(c.id))
      .sort((a, b) => (DIFF_RANK[a.difficulty] ?? 9) - (DIFF_RANK[b.difficulty] ?? 9))
      .map((c) => {
        const p = problems.get(c.id)!;
        return {
          id: c.id,
          title: c.title,
          body: c.body_md,
          difficulty: c.difficulty,
          verified: c.is_verified,
          inputFormat: p.input_format,
          outputFormat: p.output_format,
          constraints: p.constraints_md,
          setupSql: p.setup_sql,
          languages: p.languages,
          tests: tests
            .filter((t) => t.question_id === c.id)
            .map((t) => ({ id: t.id, input: t.input_data, expected: t.expected_output })),
          hints: [...c.hints].sort((a, b) => a.hint_order - b.hint_order).map((h) => h.body_md),
        };
      });
  }

  return (
    <>
      <Link href="/dashboard" className="text-sm text-blue-400 underline">
        ← Back to my plan
      </Link>
      <h1 className="text-2xl font-bold">{topic.name}</h1>

      {concept ? (
        <section className="rounded border border-gray-600 p-5">
          <Md text={concept.content_md} />
        </section>
      ) : (
        <p className="rounded border border-gray-600 p-5 text-yellow-400">Material for this topic is coming soon.</p>
      )}

      {questions.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="text-xl font-semibold">Practice</h2>
          <Practice questions={questions} />
        </section>
      )}

      {codeQuestions.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="text-xl font-semibold">Coding practice</h2>
          <CodePractice questions={codeQuestions} />
        </section>
      )}
    </>
  );
}