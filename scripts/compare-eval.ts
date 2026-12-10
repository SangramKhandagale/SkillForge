import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { aiEvaluate } from "../lib/run/ai-eval";
import { outputsMatch } from "../lib/run/compare";

for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
  if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
}

type Problem = { id: string; title: string; statement: string; input_format: string; output_format: string; tests: { input: string; expected: string }[] };
type Sub = { problem: string; kind: string; code: string };

function runPy(code: string, input: string): { out: string; err: string | null } {
  for (const [cmd, pre] of [["python", []], ["py", ["-3"]]] as [string, string[]][]) {
    const r = spawnSync(cmd, [...pre, "-c", code], { input, encoding: "utf8", timeout: 5000 });
    if (r.error && (r.error as NodeJS.ErrnoException).code === "ENOENT") continue;
    if (r.error) return { out: "", err: r.error.message };
    return { out: r.stdout ?? "", err: r.status === 0 ? null : (r.stderr || "error").slice(-200) };
  }
  throw new Error("Python was not found. Install it and check that `python --version` works.");
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const data = JSON.parse(readFileSync("experiments/eval-set.json", "utf8")) as { problems: Problem[]; submissions: Sub[] };
  const problems = new Map(data.problems.map((p) => [p.id, p]));
  const rows: { kind: string; truth: boolean; ai: boolean; testAgree: number; testTotal: number }[] = [];

  for (const [i, s] of data.submissions.entries()) {
    const p = problems.get(s.problem)!;
    const truthTests = p.tests.map((t) => {
      const r = runPy(s.code, t.input);
      return !r.err && outputsMatch(r.out, t.expected, "python", s.code);
    });
    const truth = truthTests.every(Boolean);

    let aiTests: boolean[] = p.tests.map(() => false);
    try {
      const ev = await aiEvaluate({
        language: "python", title: p.title, statement: p.statement,
        inputFormat: p.input_format, outputFormat: p.output_format, code: s.code,
        tests: p.tests.map((t, k) => ({ id: String(k), input: t.input })),
      });
      aiTests = p.tests.map((t, k) => ev.compiles && outputsMatch(ev.predicted[String(k)] ?? "", t.expected, "python", s.code));
    } catch (e) {
      console.log(`#${i + 1} AI error:`, e instanceof Error ? e.message : e);
    }
    const ai = aiTests.every(Boolean);
    const agree = aiTests.filter((v, k) => v === truthTests[k]).length;
    rows.push({ kind: s.kind, truth, ai, testAgree: agree, testTotal: p.tests.length });
    console.log(`#${String(i + 1).padStart(2)} ${s.problem.padEnd(4)} ${s.kind.padEnd(14)} real=${truth ? "PASS" : "FAIL"}  ai=${ai ? "PASS" : "FAIL"} ${truth === ai ? "" : "  <-- MISMATCH"}`);
    await sleep(2000);
  }

  const n = rows.length;
  const correct = rows.filter((r) => r.truth === r.ai).length;
  const falsePass = rows.filter((r) => !r.truth && r.ai).length;
  const falseFail = rows.filter((r) => r.truth && !r.ai).length;
  const testAgree = rows.reduce((a, r) => a + r.testAgree, 0);
  const testTotal = rows.reduce((a, r) => a + r.testTotal, 0);
  const byKind: Record<string, string> = {};
  for (const k of new Set(rows.map((r) => r.kind))) {
    const g = rows.filter((r) => r.kind === k);
    byKind[k] = `${g.filter((r) => r.truth === r.ai).length}/${g.length} verdicts matched real execution`;
  }

  const summary = {
    submissions: n,
    verdict_accuracy: `${correct}/${n} (${((100 * correct) / n).toFixed(1)}%)`,
    false_passes: falsePass,
    false_fails: falseFail,
    per_test_agreement: `${testAgree}/${testTotal} (${((100 * testAgree) / testTotal).toFixed(1)}%)`,
    by_kind: byKind,
  };
  console.log("\n", JSON.stringify(summary, null, 2));
  mkdirSync("experiments", { recursive: true });
  writeFileSync("experiments/results.json", JSON.stringify({ summary, rows }, null, 2));
}
main().catch((e) => console.error(e instanceof Error ? e.message : e));