export type DayTitle = { title: string; note: string };
type DayInput = { day: number; topics: string[] };

const SYSTEM_PROMPT = `You write short headings for a student's day-by-day study plan.
Input is a JSON array of days. Each day has a list of topic names.
Return ONLY JSON: {"days":[{"day":number,"title":string,"note":string}]}
Rules:
- One entry per input day, using the same day numbers.
- title: at most 8 words, summarising that day's topics.
- note: at most 20 words, practical and encouraging.
- Mention only topics listed for that day. Never add, remove or reorder topics.`;

async function askGroq(batch: DayInput[]): Promise<Map<number, DayTitle>> {
  const out = new Map<number, DayTitle>();
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey || batch.length === 0) return out;
  const model = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
  const valid = new Set(batch.map((d) => d.day));

  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(25000),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: 2500,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: JSON.stringify(batch.map((d) => ({ day: d.day, topics: d.topics.slice(0, 10) }))),
          },
        ],
      }),
    });
    if (!res.ok) {
      console.error("Groq titles error:", (await res.text().catch(() => "")).slice(0, 300));
      return out;
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string") return out;
    const parsed = JSON.parse(content);
    if (!Array.isArray(parsed?.days)) return out;
    for (const item of parsed.days) {
      if (!Number.isInteger(item?.day) || !valid.has(item.day)) continue;
      const title = typeof item.title === "string" ? item.title.trim().slice(0, 80) : "";
      const note = typeof item.note === "string" ? item.note.trim().slice(0, 160) : "";
      if (title) out.set(item.day, { title, note });
    }
  } catch (e) {
    console.error("Day titles batch failed:", e instanceof Error ? e.message : e);
  }
  return out;
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

// batches of 8 days; days that come back empty get one retry; the plan saves either way
export async function writeDayTitles(days: DayInput[]): Promise<Map<number, DayTitle>> {
  const out = new Map<number, DayTitle>();
  const firstDays = days.slice(0, 40);

  const results = await Promise.all(chunk(firstDays, 8).map((b) => askGroq(b)));
  for (const m of results) for (const [k, v] of m) out.set(k, v);

  const missing = firstDays.filter((d) => !out.has(d.day));
  if (missing.length > 0 && missing.length <= 16) {
    for (const b of chunk(missing, 8)) {
      const m = await askGroq(b);
      for (const [k, v] of m) out.set(k, v);
    }
  }
  return out;
}