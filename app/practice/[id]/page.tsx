
import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Workspace, { type WorkspaceQuestion } from "./workspace";

export default function ProblemPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-6">Loading...</p>}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();

  const { id } = await params;

  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: q } = await supabase
    .from("questions")
    .select(
      "id, title, body_md, difficulty, is_verified, question_type, topics(name, slug), hints(hint_order, body_md)"
    )
    .eq("id", id)
    .eq("status", "published")
    .eq("question_type", "coding")
    .maybeSingle();

  if (!q) notFound();

  const [{ data: p }, { data: tests }] = await Promise.all([
    supabase
      .from("coding_problems")
      .select(
        "input_format, output_format, constraints_md, setup_sql, languages"
      )
      .eq("question_id", id)
      .maybeSingle(),

    supabase
      .from("test_cases")
      .select("id, input_data, expected_output")
      .eq("question_id", id)
      .eq("is_hidden", false)
      .order("sort_order"),
  ]);

  if (!p) notFound();

  const topic = (
    Array.isArray(q.topics) ? q.topics[0] : q.topics
  ) as { name: string; slug: string } | null;

  const hints = (
    (q.hints ?? []) as { hint_order: number; body_md: string }[]
  )
    .sort((a, b) => a.hint_order - b.hint_order)
    .map((h) => h.body_md);

  const wq: WorkspaceQuestion = {
    id: q.id,
    title: q.title,
    body: q.body_md,
    difficulty: q.difficulty,
    verified: q.is_verified,
    topicName: topic?.name ?? "",
    inputFormat: p.input_format,
    outputFormat: p.output_format,
    constraints: p.constraints_md,
    setupSql: p.setup_sql,
    languages: p.languages,
    tests: (tests ?? []).map((t) => ({
      id: t.id,
      input: t.input_data,
      expected: t.expected_output,
    })),
    hints,
  };

  return (
    <div className="flex h-screen flex-col">
      <header className="flex items-center gap-4 border-b border-gray-800 px-4 py-2 text-sm">
        <Link href="/practice" className="text-blue-400 underline">
          ← Problems
        </Link>

        {topic && (
          <Link
            href={`/learn/${topic.slug}`}
            className="text-gray-400 hover:underline"
          >
            Lesson: {topic.name}
          </Link>
        )}
      </header>

      <Workspace q={wq} />
    </div>
  );
}
