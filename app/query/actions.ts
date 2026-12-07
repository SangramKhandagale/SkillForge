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
export type TermResult = { term: string; matches: MatchedTopic[] };
export type QueryState = {
  error?: string;
  queryId?: string;
  extracted?: Extracted;
  results?: TermResult[];
  gaps?: string[];
};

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

    const results: TermResult[] = [...byTerm.entries()].map(([term, ms]) => ({
      term,
      matches: ms,
    }));
    const gaps = results.filter((r) => r.matches.length === 0).map((r) => r.term);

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