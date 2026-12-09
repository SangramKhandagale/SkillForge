import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnv() {
  const text = readFileSync(".env.local", "utf8");
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
}

async function main() {
  loadEnv();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing Supabase keys in .env.local");
  const supabase = createClient(url, key, { auth: { persistSession: false } });

  const files = readdirSync("content").filter((f) => f.endsWith(".json")).sort();
  if (files.length === 0) throw new Error("No .json files in the content folder");

  let total = 0;
  for (const file of files) {
    // remove ```json fences if the AI reply was pasted with them
    const raw = readFileSync(join("content", file), "utf8")
      .replace(/^\s*```(?:json)?\s*/i, "")
      .replace(/\s*```\s*$/, "");
    let items: unknown;
    try {
      items = JSON.parse(raw);
    } catch (e) {
      console.error(`SKIPPED ${file}: not valid JSON (${e instanceof Error ? e.message : e})`);
      continue;
    }
    if (!Array.isArray(items)) {
      console.error(`SKIPPED ${file}: the file must contain a JSON array`);
      continue;
    }
    for (let i = 0; i < items.length; i += 100) {
      const chunk = items.slice(i, i + 100).map((payload) => ({ payload }));
      const { error } = await supabase.from("stg_content").insert(chunk);
      if (error) throw new Error(`${file}: ${error.message}`);
    }
    total += items.length;
    console.log(`${file}: ${items.length} items sent`);
  }
  console.log(`Done. ${total} items are waiting in stg_content. Now run load_content().`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});