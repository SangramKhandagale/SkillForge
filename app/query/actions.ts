"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanQueryText } from "@/lib/query/clean";
import { extractWithGroq, type Extracted } from "@/lib/query/extract";
import { extractPdfText } from "@/lib/pdf/extract";
import { COMPANY_TYPES, TYPE_EMPHASIS } from "@/lib/query/company-type";
import { allow, BUSY_MESSAGE } from "@/lib/extra/rate-limit";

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

export type AnalyzeResult = {
  error?: string;
  queryId?: string;
  extracted?: Extracted;
  coreMinutes?: number;
  topicCount?: number;
  usedPdf?: boolean;
  ask?: { hours: boolean; days: boolean; company: boolean; level: boolean };
};

export type FinalResult = {
  error?: string;
  queryId?: string;
  extracted?: Extracted;
  results?: TermResult[];
  gaps?: string[];
  typeEmphasis?: Record<string, "low" | "high">;
};

const LEVELS = ["fresher", "junior", "mid", "senior"];
const norm = (s: string) => s.toLowerCase().trim();
const searchTermsOf = (e: Extracted) => [
  ...new Set([...e.terms, ...e.rounds, ...Object.keys(e.emphasis)]),
];

async function currentUserId(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

// Step 1: read the text (and PDF), extract, and work out what is still missing
export async function analyzeQuery(formData: FormData): Promise<AnalyzeResult> {
  const uid = await currentUserId();
  if (!uid) redirect("/login");
  
  if (!(await allow(uid, "analyze", 12, 3600))) return { error: BUSY_MESSAGE };

  const typed = String(formData.get("query") ?? "");
  const file = formData.get("pdf");
  let pdfText = "";
  let usedPdf = false;
  if (file instanceof File && file.size > 0) {
    const r = await extractPdfText(new Uint8Array(await file.arrayBuffer()));
    if (!r.ok) return { error: r.error };
    pdfText = r.text;
    usedPdf = true;
  }

  const cleaned = cleanQueryText(typed + "\n" + pdfText);
  if (cleaned.length < 3) return { error: "Please type what you are preparing for, or upload a PDF." };

  const admin = createAdminClient();
  const { data: row, error: insertError } = await admin
    .from("student_queries")
    .insert({
      user_id: uid,
      source: usedPdf ? "pdf" : "text",
      raw_text: (typed + (usedPdf ? "\n[PDF text]\n" + pdfText : "")).slice(0, 6000),
      cleaned_text: cleaned,
    })
    .select("id")
    .single();
  if (insertError || !row) return { error: "Could not save your query. Try again." };

  const fail = async (message: string): Promise<AnalyzeResult> => {
    await admin.from("student_queries").update({ status: "failed", error_message: message }).eq("id", row.id);
    return { error: message };
  };

  try {
    const extracted = await extractWithGroq(cleaned);
    if (extracted.terms.length === 0) {
      return await fail("We could not find any technical topics. Try naming skills or topics, like 'SQL, OOP, arrays'.");
    }

    const includeDrafts = process.env.INCLUDE_DRAFT_CONTENT === "true";
    const { data: cands, error } = await admin.rpc("get_plan_topics", {
      p_terms: searchTermsOf(extracted),
      p_include_drafts: includeDrafts,
    });
    if (error) return await fail(`Matching failed: ${error.message}`);

    const rows = (cands ?? []) as { commonness: string; estimated_minutes: number | null }[];
    if (rows.length === 0) {
      for (const t of extracted.terms.slice(0, 10)) await admin.rpc("log_content_gap", { p_term: t });
      return await fail("We have no material for those topics yet. We have noted it. Try other topics.");
    }
    const coreMinutes = rows
      .filter((r) => r.commonness === "core")
      .reduce((s, r) => s + Math.max(10, r.estimated_minutes ?? 30), 0);

    await admin
      .from("student_queries")
      .update({
        status: "clarifying",
        extracted_json: { ...extracted, core_minutes: coreMinutes, topic_count: rows.length },
      })
      .eq("id", row.id);

    return {
      queryId: row.id,
      extracted,
      coreMinutes,
      topicCount: rows.length,
      usedPdf,
      ask: {
        hours: extracted.daily_minutes === null,
        days: extracted.days_left === null,
        company: extracted.company_type === null,
        level: extracted.level === "unknown",
      },
    };
  } catch (e) {
    return await fail(e instanceof Error ? e.message : "Something went wrong.");
  }
}

// Step 2: take the answers, validate them, save, and build the preview
export async function finalizeQuery(input: {
  queryId: string;
  hoursMinutes?: number;
  days?: number;
  companyType?: string;
  level?: string;
}): Promise<FinalResult> {
  const uid = await currentUserId();
  if (!uid) redirect("/login");
  if (!/^[0-9a-f-]{36}$/i.test(String(input.queryId))) return { error: "Invalid request." };

  const admin = createAdminClient();
  const { data: q } = await admin
    .from("student_queries")
    .select("id, user_id, status, extracted_json")
    .eq("id", input.queryId)
    .maybeSingle();
  if (!q || q.user_id !== uid) return { error: "We could not find that query." };
  if (q.status !== "clarifying" && q.status !== "matched") return { error: "Please start again." };

  const ex = (q.extracted_json ?? {}) as unknown as Extracted & { core_minutes?: number };

  // never trust the browser: validate every answer
  const minutes = Math.round(Number(input.hoursMinutes ?? ex.daily_minutes));
  const days = Math.round(Number(input.days ?? ex.days_left));
  if (!Number.isFinite(minutes) || minutes < 30 || minutes > 720) return { error: "Choose a daily study time between 30 minutes and 12 hours." };
  if (!Number.isFinite(days) || days < 1 || days > 365) return { error: "Choose a number of days between 1 and 365." };

  const level = LEVELS.includes(String(input.level)) ? String(input.level) : ex.level;
  const rawType = String(input.companyType ?? ex.company_type ?? "unsure");
  const companyType = (COMPANY_TYPES as readonly string[]).includes(rawType) ? rawType : "unsure";
  const typeEmphasis = TYPE_EMPHASIS[companyType] ?? {};

  const final = { ...ex, level, company_type: companyType === "unsure" ? null : companyType } as Extracted;
  await admin
    .from("student_queries")
    .update({
      status: "matched",
      extracted_json: {
        ...final,
        core_minutes: ex.core_minutes,
        type_emphasis: typeEmphasis,
        plan: { daysLeft: days, dailyMinutes: minutes },
      },
    })
    .eq("id", q.id);

  // preview, same logic as before
  const includeDrafts = process.env.INCLUDE_DRAFT_CONTENT === "true";
  const { data: matches, error: matchError } = await admin.rpc("match_query_terms", {
    p_terms: searchTermsOf(final),
    p_include_drafts: includeDrafts,
  });
  if (matchError) return { error: `Matching failed: ${matchError.message}` };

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
  for (const a of subAliases ?? []) termToSubject.set(a.alias_norm as string, a.subject_id as string);

  const counts = new Map<string, number>();
  const countFor = async (id: string) => {
    if (counts.has(id)) return counts.get(id)!;
    let c = admin.from("topics").select("id", { count: "exact", head: true }).eq("subject_id", id);
    if (!includeDrafts) c = c.eq("status", "published");
    const { count } = await c;
    counts.set(id, count ?? 0);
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
  const gaps = results.filter((r) => r.matches.length === 0 && !r.subject).map((r) => r.term);
  for (const g of gaps) await admin.rpc("log_content_gap", { p_term: g });

  return { queryId: q.id, extracted: final, results, gaps, typeEmphasis };
}