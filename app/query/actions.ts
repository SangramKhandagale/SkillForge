"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanQueryText } from "@/lib/query/clean";
import { extractWithGroq, type Extracted } from "@/lib/query/extract";

export type MatchedTopic = {
  topic_slug: string;
  topic_name: string;
  subject_slug: string;
  match_type: string;
  score: number;
};
export type TermResult = {
  term: string;
  matches: MatchedTopic[];
  subject?: { name: string; topics: number };
};
export type QueryState = {
  error?: string;
  queryId?: string;
  extracted?: Extracted;
  results?: TermResult[];
  gaps?: string[];
};

const norm = (s: string) => s.toLowerCase().trim();

export async function runQuery(
  _prev: QueryState,
  formData: FormData
): Promise<QueryState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const raw = String(formData.get("query") ?? "");
  const daysLeft = Number(formData.get("days_left"));
  const dailyMinutes = Number(formData.get("daily_minutes"));

  const cleaned = cleanQueryText(raw);
  if (cleaned.length < 3) return { error: "Please type what you are preparing for." };
  if (!Number.isInteger(daysLeft) || daysLeft < 1 || daysLeft > 365) {
    return { error: "Days left must be between 1 and 365." };
  }
  if (!Number.isInteger(dailyMinutes) || dailyMinutes < 15 || dailyMinutes > 1440) {
    return { error: "Please choose your daily study time." };
  }

  const admin = createAdminClient();
  const { data: row, error: insertError } = await admin
    .from("student_queries")
    .insert({
      user_id: user.id,
      source: "text",
      raw_text: raw.slice(0, 6000),
      cleaned_text: cleaned,
    })
    .select("id")
    .single();
  if (insertError || !row) return { error: "Could not save your query. Try again." };

  const fail = async (message: string): Promise<QueryState> => {
    await admin
      .from("student_queries")
      .update({ status: "failed", error_message: message })
      .eq("id", row.id);
    return { error: message };
  };

  try {
    const extracted = await extractWithGroq(cleaned);
    if (extracted.terms.length === 0) {
      return await fail(
        "We could not find any technical topics in your text. Try naming skills or topics, like 'SQL, OOP, arrays'."
      );
    }

    const searchTerms = [
      ...new Set([...extracted.terms, ...extracted.rounds, ...Object.keys(extracted.emphasis)]),
    ];

    const includeDrafts = process.env.INCLUDE_DRAFT_CONTENT === "true";
    const { data: matches, error: matchError } = await admin.rpc("match_query_terms", {
      p_terms: searchTerms,
      p_include_drafts: includeDrafts,
    });
    if (matchError) return await fail(`Matching failed: ${matchError.message}`);

    // which terms are really whole subjects ("dsa", "hr", "dbms-sql", "oops"...)?
    const [{ data: subs }, { data: subAliases }] = await Promise.all([
      admin.from("subjects").select("id, slug, name"),
      admin.from("subject_aliases").select("alias_norm, subject_id"),
    ]);
    const subjectById = new Map((subs ?? []).map((s) => [s.id as string, s]));
    const termToSubject = new Map<string, string>();
    for (const s of subs ?? []) {
      termToSubject.set(s.slug as string, s.id as string);
      termToSubject.set((s.slug as string).replace(/-/g, " "), s.id as string);
      termToSubject.set(norm(s.name as string), s.id as string);
    }
    for (const a of subAliases ?? []) {
      termToSubject.set(a.alias_norm as string, a.subject_id as string);
    }

    const topicCounts = new Map<string, number>();
    const countFor = async (subjectId: string) => {
      if (topicCounts.has(subjectId)) return topicCounts.get(subjectId)!;
      let q = admin
        .from("topics")
        .select("id", { count: "exact", head: true })
        .eq("subject_id", subjectId);
      if (!includeDrafts) q = q.eq("status", "published");
      const { count } = await q;
      topicCounts.set(subjectId, count ?? 0);
      return count ?? 0;
    };

    const byTerm = new Map<string, MatchedTopic[]>();
    for (const m of matches ?? []) {
      const list = byTerm.get(m.term) ?? [];
      if (m.match_type !== "none" && m.topic_slug) {
        list.push({
          topic_slug: m.topic_slug,
          topic_name: m.topic_name,
          subject_slug: m.subject_slug,
          match_type: m.match_type,
          score: m.score,
        });
      }
      byTerm.set(m.term, list);
    }

    const results: TermResult[] = [];
    for (const [term, ms] of byTerm.entries()) {
      const sid = termToSubject.get(norm(term));
      const subj = sid ? subjectById.get(sid) : undefined;
      let subject: TermResult["subject"];
      if (subj) {
        const topics = await countFor(sid!);
        if (topics > 0) subject = { name: subj.name as string, topics };
      }
      results.push({ term, matches: ms, subject });
    }

    // a term is only a gap if it has no topic matches AND is not a whole subject
    const gaps = results
      .filter((r) => r.matches.length === 0 && !r.subject)
      .map((r) => r.term);

    for (const g of gaps) {
      await admin.rpc("log_content_gap", { p_term: g });
    }

    await admin
      .from("student_queries")
      .update({
        status: "matched",
        extracted_json: { ...extracted, plan: { daysLeft, dailyMinutes } },
      })
      .eq("id", row.id);

    return { queryId: row.id, extracted, results, gaps };
  } catch (e) {
    return await fail(e instanceof Error ? e.message : "Something went wrong.");
  }
}