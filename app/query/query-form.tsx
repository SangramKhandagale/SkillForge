"use client";

import { useActionState, useState, useTransition } from "react";
import { analyzeQuery, finalizeQuery, type AnalyzeResult, type FinalResult } from "./actions";
import { buildMyPlan, type PlanState } from "./plan-actions";
import { recommendDays, recommendHours } from "@/lib/query/recommend";

const box = "rounded border border-gray-500 bg-transparent p-3";
const initialPlan: PlanState = {};

type Opt = { value: string; label: string; recommended?: boolean };

function Question(props: {
  title: string;
  hint?: string;
  options: Opt[];
  value: string;
  other: string;
  onValue: (v: string) => void;
  onOther: (v: string) => void;
  otherLabel?: string;
}) {
  return (
    <div className="flex flex-col gap-2 rounded border border-gray-700 p-4">
      <p className="font-medium">{props.title}</p>
      {props.hint && <p className="text-xs text-gray-400">{props.hint}</p>}
      <div className="flex flex-wrap gap-2">
        {props.options.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => props.onValue(o.value)}
            className={`rounded border px-3 py-2 text-sm ${props.value === o.value ? "border-blue-500 bg-blue-900/40" : "border-gray-600"}`}
          >
            {o.label}
            {o.recommended && <span className="ml-1 text-xs text-green-400">(recommended)</span>}
          </button>
        ))}
        {props.otherLabel && (
          <button
            type="button"
            onClick={() => props.onValue("other")}
            className={`rounded border px-3 py-2 text-sm ${props.value === "other" ? "border-blue-500 bg-blue-900/40" : "border-gray-600"}`}
          >
            Other
          </button>
        )}
      </div>
      {props.value === "other" && (
        <input
          type="number"
          min={1}
          value={props.other}
          onChange={(e) => props.onOther(e.target.value)}
          placeholder={props.otherLabel}
          className={box}
        />
      )}
    </div>
  );
}

export default function QueryForm() {
  const [analysis, setAnalysis] = useState<AnalyzeResult | null>(null);
  const [final, setFinal] = useState<FinalResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [planState, planAction, planPending] = useActionState(buildMyPlan, initialPlan);

  const [hours, setHours] = useState("");
  const [hoursOther, setHoursOther] = useState("");
  const [days, setDays] = useState("");
  const [daysOther, setDaysOther] = useState("");
  const [company, setCompany] = useState("");
  const [level, setLevel] = useState("");

  function onAnalyze(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError(null);
    setFinal(null);
    startTransition(async () => {
      const res = await analyzeQuery(fd);
      if (res.error) {
        setError(res.error);
        setAnalysis(null);
      } else {
        setAnalysis(res);
        setHours("");
        setDays("");
        setCompany("");
        setLevel("");
      }
    });
  }

  const ask = analysis?.ask;
  const core = analysis?.coreMinutes ?? 0;
  const statedMinutes = analysis?.extracted?.daily_minutes ?? null;

  const hoursNum = hours === "other" ? Math.round(Number(hoursOther) * 60) : Number(hours);
  const effectiveMinutes = statedMinutes ?? (hoursNum || recommendHours(core));
  const reco = recommendDays(core, effectiveMinutes);
  const recoHours = recommendHours(core);

  const hourOptions: Opt[] = [60, 120, 180, 240].map((m) => ({
    value: String(m),
    label: `${m / 60} hour${m === 60 ? "" : "s"}`,
    recommended: m === recoHours,
  }));
  const dayValues = [...new Set([reco.fast, reco.recommended, reco.relaxed])].sort((a, b) => a - b);
  const dayOptions: Opt[] = dayValues.map((d) => ({
    value: String(d),
    label: `${d} days`,
    recommended: d === reco.recommended,
  }));

  const daysNum = days === "other" ? Math.round(Number(daysOther)) : Number(days);
  const ready =
    (!ask?.hours || (hoursNum >= 30 && hoursNum <= 720)) &&
    (!ask?.days || (daysNum >= 1 && daysNum <= 365)) &&
    (!ask?.company || company !== "") &&
    (!ask?.level || level !== "");

  function onConfirm() {
    if (!analysis?.queryId) return;
    setError(null);
    startTransition(async () => {
      const res = await finalizeQuery({
        queryId: analysis.queryId!,
        hoursMinutes: ask?.hours ? hoursNum : undefined,
        days: ask?.days ? daysNum : undefined,
        companyType: ask?.company ? company : undefined,
        level: ask?.level ? level : undefined,
      });
      if (res.error) setError(res.error);
      else setFinal(res);
    });
  }

  const anyQuestion = ask && (ask.hours || ask.days || ask.company || ask.level);

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onAnalyze} className="flex flex-col gap-3">
        <textarea
          name="query"
          rows={6}
          maxLength={6000}
          placeholder="Tell us what you are preparing for. Example: Fresher backend developer, need Python, SQL, OOP and data structures. Or paste a job description."
          className={box}
        />
        <label className="flex flex-col gap-1 text-sm text-gray-400">
          Or upload a job description PDF (text PDFs, up to 5 MB)
          <input name="pdf" type="file" accept="application/pdf" className="text-sm" />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="rounded bg-blue-600 p-3 font-semibold text-white disabled:opacity-50"
        >
          {pending && !analysis ? "Reading your request..." : analysis ? "Start over" : "Analyse my request"}
        </button>
      </form>

      {error && <p className="text-red-400">{error}</p>}

      {analysis?.extracted && !final && (
        <section className="flex flex-col gap-4">
          <div className="rounded border border-gray-600 p-4 text-sm">
            <h2 className="mb-1 text-lg font-semibold">What we understood</h2>
            <p>Role: {analysis.extracted.role_type ?? "not mentioned"}</p>
            <p>Topics: {analysis.extracted.terms.slice(0, 12).join(", ")}</p>
            {analysis.extracted.daily_minutes !== null && <p>Daily time: {analysis.extracted.daily_minutes / 60} h (you said)</p>}
            {analysis.extracted.days_left !== null && <p>Time available: {analysis.extracted.days_left} days (you said)</p>}
            <p className="mt-1 text-gray-400">
              Your request covers about {Math.round(core / 60)} hours of core material across {analysis.topicCount} topics.
            </p>
          </div>

          {anyQuestion && <h2 className="text-lg font-semibold">A few quick questions</h2>}

          {ask?.hours && (
            <Question
              title="How many hours can you study per day?"
              options={hourOptions}
              value={hours}
              other={hoursOther}
              onValue={setHours}
              onOther={setHoursOther}
              otherLabel="Hours per day (for example 2.5)"
            />
          )}
          {ask?.days && (
            <Question
              title="How many days do you have?"
              hint={`Recommended: ${reco.recommended} days. Your request covers about ${Math.round(core / 60)} hours of core material, so ${reco.recommended} days at ${(effectiveMinutes / 60).toFixed(1).replace(".0", "")} h/day covers it with a day for revision.`}
              options={dayOptions}
              value={days}
              other={daysOther}
              onValue={setDays}
              onOther={setDaysOther}
              otherLabel="Number of days"
            />
          )}
          {ask?.company && (
            <Question
              title="What kind of company are you preparing for?"
              hint="This only adjusts how much time each subject gets. You can see and change it afterwards."
              options={[
                { value: "service", label: "Service-based" },
                { value: "product", label: "Product-based" },
                { value: "startup", label: "Startup" },
                { value: "unsure", label: "Not sure" },
              ]}
              value={company}
              other=""
              onValue={setCompany}
              onOther={() => {}}
            />
          )}
          {ask?.level && (
            <Question
              title="What is your experience level?"
              options={[
                { value: "fresher", label: "Fresher" },
                { value: "junior", label: "1 to 2 years" },
                { value: "mid", label: "3 to 5 years" },
                { value: "senior", label: "5+ years" },
              ]}
              value={level}
              other=""
              onValue={setLevel}
              onOther={() => {}}
            />
          )}

          <button
            type="button"
            onClick={onConfirm}
            disabled={pending || !ready}
            className="rounded bg-blue-600 p-3 font-semibold text-white disabled:opacity-50"
          >
            {pending ? "Preparing your preview..." : "Show my preview"}
          </button>
        </section>
      )}

      {final?.results && final.queryId && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">What we found</h2>
          {final.typeEmphasis && Object.keys(final.typeEmphasis).length > 0 && (
            <p className="text-sm text-gray-400">
              Suggested emphasis for your company type (applies only to subjects in your plan):{" "}
              {Object.entries(final.typeEmphasis).map(([s, v]) => `${s} (${v === "high" ? "more" : "less"})`).join(", ")}.
              This is a suggestion, not a claim about any company.
            </p>
          )}
          <p className="text-sm text-gray-400">This is a short preview. Your plan will use every matching topic.</p>
          {final.results.map((r) => (
            <div key={r.term} className="rounded border border-gray-700 p-3">
              <p className="font-medium">{r.term}</p>
              {r.subject && (
                <p className="text-sm text-green-400">
                  Whole subject: {r.subject.name} ({r.subject.topics} topics). Your plan will use the most important ones first.
                </p>
              )}
              {r.matches.length === 0 && !r.subject ? (
                <p className="text-sm text-yellow-400">No material yet. We have noted this.</p>
              ) : (
                <ul className="mt-1 text-sm text-gray-300">
                  {r.matches.map((m) => (
                    <li key={m.topic_slug}>
                      {m.topic_name} <span className="text-gray-500">({m.subject_slug}, {m.match_type})</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}

          <form action={planAction} className="flex flex-col gap-2">
            <input type="hidden" name="query_id" value={final.queryId} />
            <button
              type="submit"
              disabled={planPending}
              className="rounded bg-green-600 p-3 font-semibold text-white disabled:opacity-50"
            >
              {planPending ? "Building your plan..." : "Build my plan"}
            </button>
            {planState.error && <p className="text-red-400">{planState.error}</p>}
          </form>
        </section>
      )}
    </div>
  );
}