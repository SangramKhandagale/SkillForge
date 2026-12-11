import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Md from "./md";
import Practice, { type PracticeQuestion } from "./practise";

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

  const [{ data: concept }, { data: qData }, { count: codingCount }] = await Promise.all([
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
      .select("id", { count: "exact", head: true })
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

      {(codingCount ?? 0) > 0 && (
        <Link
          href={`/practice?topic=${slug}`}
          className="rounded border border-blue-500 p-4 text-center font-semibold text-blue-300 hover:bg-gray-900"
        >
          Practice {codingCount} coding problem{codingCount === 1 ? "" : "s"} for this topic →
        </Link>
      )}
    </>
  );
}