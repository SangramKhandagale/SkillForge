import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
  if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing Supabase keys in .env.local");
  const sb = createClient(url, key, { auth: { persistSession: false } });

  const files = readdirSync("coding").filter((f) => f.endsWith(".json")).sort();
  if (files.length === 0) throw new Error("No .json files in the coding folder");

  let total = 0;
  for (const file of files) {
    const raw = readFileSync(join("coding", file), "utf8")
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
      console.error(`SKIPPED ${file}: must contain a JSON array`);
      continue;
    }
    for (let i = 0; i < items.length; i += 50) {
      const { error } = await sb.from("stg_coding").insert(items.slice(i, i + 50).map((payload) => ({ payload })));
      if (error) throw new Error(`${file}: ${error.message}`);
    }
    total += items.length;
    console.log(`${file}: ${items.length} problems sent`);
  }
  console.log(`Done. ${total} problems are waiting. Now run load_coding(). Move sent files into coding/done/.`);
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});