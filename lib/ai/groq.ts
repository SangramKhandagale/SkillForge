export async function groqJson(opts: {
  system: string;
  user: string;
  maxTokens: number;
  timeoutMs?: number;
}): Promise<Record<string, unknown>> {
  const keys = [process.env.GROQ_API_KEY, process.env.GROQ_API_KEY_2].filter((k): k is string => !!k);
  if (keys.length === 0) throw new Error("GROQ_API_KEY is missing in .env.local");
  const model = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
  let rateLimited = false;

  for (const key of keys) {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(opts.timeoutMs ?? 45000),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: opts.maxTokens,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user },
        ],
      }),
    });
    if (res.status === 429) {
      rateLimited = true;
      continue;
    }
    if (!res.ok) {
      console.error("Groq error body:", (await res.text().catch(() => "")).slice(0, 300));
      throw new Error(`Groq request failed (${res.status}).`);
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) throw new Error("Groq returned an empty answer.");
    try {
      const parsed = JSON.parse(content);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      /* fall through */
    }
    throw new Error("Groq did not return valid JSON.");
  }
  throw new Error(rateLimited ? "The AI is busy right now (rate limit). Try again in a minute." : "AI request failed.");
}