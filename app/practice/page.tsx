import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ProblemList,{type ProblemItem} from "./problem-list";

export default function PracticePage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col gap-5 p-6">
      <Suspense fallback={<p>Loading problems...</p>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

type Row = {
  id: string;
  title: string;
  difficulty: string;
  topics: { name: string; slug: string } | { name: string; slug: string }[] | null;
  coding_problems: { languages: string[] } | { languages: string[] }[] | null;
};
type SubRow = { attempts: { question_id: string } | { question_id: string }[] | null };

const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? v[0] ?? null : v);

async function Content({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const { topic } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: qs }, { data: subs }] = await Promise.all([
    supabase
      .from("questions")
      .select("id, title, difficulty, topics(name, slug), coding_problems(languages)")
      .eq("status", "published")
      .eq("question_type", "coding")
      .limit(1000),
    supabase.from("code_submissions").select("attempts(question_id)").eq("status", "passed").limit(1000),
  ]);

  const solved = new Set(
    ((subs ?? []) as unknown as SubRow[]).map((s) => one(s.attempts)?.question_id).filter((x): x is string => !!x)
  );

  const items: ProblemItem[] = ((qs ?? []) as unknown as Row[]).map((q) => {
    const langs = one(q.coding_problems)?.languages ?? [];
    const t = one(q.topics);
    return {
      id: q.id,
      title: q.title,
      difficulty: q.difficulty,
      topic: t?.name ?? "",
      topicSlug: t?.slug ?? "",
      category: langs.includes("sql") ? "sql" : "dsa",
      languages: langs,
      solved: solved.has(q.id),
    };
  });

  return (
    <>
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Coding practice</h1>
        <Link href="/dashboard" className="text-sm text-blue-400 underline">← Dashboard</Link>
      </header>
      <ProblemList items={items} initialTopic={topic ?? ""} />
    </>
  );
}