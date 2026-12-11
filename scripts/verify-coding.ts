import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import initSqlJs from "sql.js";
import { outputsMatch } from "../lib/run/compare";

for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
  if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
}

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const limit = Number(args.find((a) => a.startsWith("--limit="))?.split("=")[1]) || 100;

const FORBIDDEN = /\b(import\s+(os|sys|subprocess|socket|shutil|pathlib|requests|urllib)|__import__|eval\s*\(|exec\s*\(|open\s*\()/;
let pyCmd: [string, string[]] | null = null;

function runPython(code: string, input: string): { out: string; err: string | null } {
  const dir = mkdtempSync(join(tmpdir(), "sf-"));
  const file = join(dir, "main.py");
  writeFileSync(file, code);
  try {
    const cands: [string, string[]][] = pyCmd ? [pyCmd] : [["python", []], ["py", ["-3"]]];
    for (const [cmd, pre] of cands) {
      const r = spawnSync(cmd, [...pre, file], { input: input.replace(/\r\n/g, "\n") + "\n", encoding: "utf8", timeout: 5000 });
      if (r.error && (r.error as NodeJS.ErrnoException).code === "ENOENT") continue;
      pyCmd = [cmd, pre];
      if (r.error) return { out: "", err: "timeout or error: " + r.error.message };
      return { out: r.stdout ?? "", err: r.status === 0 ? null : (r.stderr || "error").slice(-200) };
    }
    throw new Error("Python was not found. Check that `python --version` works.");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing Supabase keys in .env.local");
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const SQL = await initSqlJs();

  function runSql(setup: string, extra: string, query: string): { out: string; err: string | null } {
    const db = new SQL.Database();
    try {
      db.exec(setup);
      if (extra.trim()) db.exec(extra);
      const sets = db.exec(query);
      const last = sets[sets.length - 1];
      const rows = last ? last.values.map((r: unknown[]) => r.map((v) => (v === null ? "NULL" : String(v))).join("|")) : [];
      return { out: rows.join("\n"), err: null };
    } catch (e) {
      return { out: "", err: e instanceof Error ? e.message : String(e) };
    } finally {
      db.close();
    }
  }

  const { data: qs, error } = await sb
    .from("questions")
    .select("id, title")
    .eq("question_type", "coding")
    .eq("status", "draft")
    .eq("source", "ai_generated")
    .limit(limit);
  if (error) throw new Error(error.message);
  if (!qs || qs.length === 0) return console.log("No draft coding problems to verify.");

  let ok = 0;
  let bad = 0;
  for (const q of qs) {
    const [{ data: p }, { data: tests }, { data: sol }] = await Promise.all([
      sb.from("coding_problems").select("setup_sql, languages").eq("question_id", q.id).maybeSingle(),
      sb.from("test_cases").select("input_data, expected_output, is_hidden, sort_order").eq("question_id", q.id).order("sort_order"),
      sb.from("solutions").select("language, code").eq("question_id", q.id).eq("is_primary", true).maybeSingle(),
    ]);
    const problems: string[] = [];
    if (!p || !tests || !sol?.code) problems.push("missing problem, tests or solution");
    else {
      if (sol.language === "python" && FORBIDDEN.test(sol.code)) problems.push("reference solution uses a forbidden call");
      const distinct = new Set(tests.map((t) => t.expected_output.trim()));
      if (tests.length >= 6 && distinct.size < 2) problems.push("all expected outputs are identical");
      if (problems.length === 0) {
        tests.forEach((t, i) => {
          const r =
            sol.language === "sql"
              ? runSql(p.setup_sql ?? "", t.input_data, sol.code)
              : runPython(sol.code, t.input_data);
          if (r.err) problems.push(`test ${i + 1}: solution error: ${r.err}`);
          else if (!outputsMatch(r.out, t.expected_output, sol.language, sol.code)) {
            problems.push(`test ${i + 1}: expected ${JSON.stringify(t.expected_output)} but solution printed ${JSON.stringify(r.out.trim())}`);
          }
        });
      }
    }

    if (problems.length === 0) {
      ok++;
      console.log(`PASS  ${q.title}`);
      if (!dry) {
        await sb
          .from("questions")
          .update({ status: "published", is_verified: true, source_note: "Reference solution passed all tests (execution-verified)" })
          .eq("id", q.id);
      }
    } else {
      bad++;
      console.log(`FAIL  ${q.title}`);
      for (const m of problems.slice(0, 4)) console.log("      - " + m);
    }
  }
  console.log(`\n${ok} verified${dry ? " (dry run, nothing published)" : " and published"}, ${bad} failed (still draft).`);
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});