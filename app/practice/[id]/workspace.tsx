"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import Md from "@/app/learn/[slug]/md";
import { runPython, runSql } from "@/lib/run/browser";
import { outputsMatch } from "@/lib/run/compare";
import type { CodeResult, TestView } from "@/lib/run/types";
import { askMentor,evaluateWithAi,getSubmitPack,submitBrowserRun } from "@/lib/learn/code-actions";

const Editor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => <p className="p-3 text-sm text-gray-400">Loading editor...</p>,
});

export type WorkspaceQuestion = {
  id: string;
  title: string;
  body: string;
  difficulty: string;
  verified: boolean;
  topicName: string;
  inputFormat: string | null;
  outputFormat: string | null;
  constraints: string | null;
  setupSql: string | null;
  languages: string[];
  tests: { id: string; input: string; expected: string }[];
  hints: string[];
};

const LABEL: Record<string, string> = { python: "Python", java: "Java", c: "C", cpp: "C++", sql: "SQL (SQLite)" };
const MONACO: Record<string, string> = { python: "python", java: "java", c: "c", cpp: "cpp", sql: "sql" };
const TEMPLATES: Record<string, string> = {
  python: "# Read input with input(), print the answer with print()\n",
  java: "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        // your code here\n    }\n}\n",
  c: "#include <stdio.h>\n\nint main(void) {\n    // your code here\n    return 0;\n}\n",
  cpp: "#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    // your code here\n    return 0;\n}\n",
  sql: "-- write one SELECT query\nSELECT ",
};

export default function Workspace({ q }: { q: WorkspaceQuestion }) {
  const [lang, setLang] = useState(q.languages[0]);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [plain, setPlain] = useState(false);
  const [result, setResult] = useState<CodeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "run" | "submit" | "mentor">(null);
  const [note, setNote] = useState("");
  const [mentor, setMentor] = useState<{ hint: string; concept: string } | null>(null);
  const [hintsShown, setHintsShown] = useState(0);
  const startedAt = useRef(0);

  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  const code = codes[lang] ?? TEMPLATES[lang] ?? "";
  const real = lang === "python" || lang === "sql";
  const seconds = () => (startedAt.current ? Math.round((Date.now() - startedAt.current) / 1000) : 0);
  const setCode = (v: string) => setCodes((c) => ({ ...c, [lang]: v }));
  const execute = (inputs: string[]) => (lang === "python" ? runPython(code, inputs) : runSql(q.setupSql ?? "", code, inputs));

  async function guard(kind: "run" | "submit", fn: () => Promise<void>) {
    setBusy(kind);
    setError(null);
    setMentor(null);
    setResult(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
      setNote("");
    }
  }
  const loadingNote = lang === "python" ? "Loading Python (first time takes a few seconds)..." : "Loading the SQL engine...";

  const onRun = () =>
    guard("run", async () => {
      if (real) {
        setNote(loadingNote);
        const outs = await execute(q.tests.map((t) => t.input));
        const tests: TestView[] = q.tests.map((t, i) => ({
          label: `Test ${i + 1}`,
          hidden: false,
          input: t.input,
          expected: t.expected,
          actual: outs[i].output,
          error: outs[i].error,
          passed: !outs[i].error && outputsMatch(outs[i].output, t.expected, lang, code),
        }));
        setResult({ evaluator: "execution", mode: "run", compiles: true, passed: tests.filter((t) => t.passed).length, total: tests.length, tests });
      } else {
        setNote("The AI is tracing your code...");
        const res = await evaluateWithAi({ questionId: q.id, language: lang, code, mode: "run", hintsUsed: hintsShown, seconds: seconds() });
        if (res.ok) setResult(res.result);
        else setError(res.error);
      }
    });

  const onSubmit = () =>
    guard("submit", async () => {
      if (real) {
        const pack = await getSubmitPack(q.id, lang);
        if (!pack.ok) return setError(pack.error);
        setNote(loadingNote);
        const outs = await execute(pack.tests.map((t) => t.input));
        const res = await submitBrowserRun({
          questionId: q.id,
          language: lang,
          code,
          outputs: pack.tests.map((t, i) => ({ testId: t.id, output: outs[i].output, error: outs[i].error })),
          hintsUsed: hintsShown,
          seconds: seconds(),
        });
        if (res.ok) setResult(res.result);
        else setError(res.error);
      } else {
        setNote("The AI is tracing your code against all tests...");
        const res = await evaluateWithAi({ questionId: q.id, language: lang, code, mode: "submit", hintsUsed: hintsShown, seconds: seconds() });
        if (res.ok) setResult(res.result);
        else setError(res.error);
      }
    });

  async function onMentor() {
    if (!result) return;
    setBusy("mentor");
    const failures = result.tests
      .filter((t) => !t.passed && !t.hidden)
      .slice(0, 3)
      .map((t) => ({ input: t.input ?? "", expected: t.expected ?? "", actual: t.actual ?? "", error: t.error ?? "" }));
    const res = await askMentor({ questionId: q.id, language: lang, code, compileError: result.compileError, failures });
    if (res.ok) setMentor({ hint: res.hint, concept: res.concept });
    else setError(res.error);
    setBusy(null);
  }

  const failed = result && (result.passed < result.total || !result.compiles);

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-2">
      {/* LEFT: the problem */}
      <section className="flex flex-col gap-3 overflow-y-auto border-gray-800 p-4 lg:border-r">
        <div className="flex items-center gap-2 text-xs text-gray-400">
          <span className="uppercase">{q.difficulty}</span>
          {q.topicName && <span>· {q.topicName}</span>}
          {q.verified && <span className="rounded bg-green-900 px-2 py-0.5 text-green-300">Reviewed</span>}
        </div>
        <h1 className="text-xl font-bold">{q.title}</h1>
        <Md text={q.body} />
        <div className="text-sm text-gray-400">
          {q.inputFormat && <p><b>Input:</b> {q.inputFormat}</p>}
          {q.outputFormat && <p><b>Output:</b> {q.outputFormat}</p>}
          {q.constraints && <p><b>Constraints:</b> {q.constraints}</p>}
        </div>
        {q.tests.map((t, i) => (
          <div key={t.id} className="rounded border border-gray-800 p-2 text-xs">
            <p className="mb-1 text-gray-400">Example {i + 1}</p>
            {t.input && <pre className="overflow-x-auto">Input:{"\n"}{t.input}</pre>}
            <pre className="overflow-x-auto">Output:{"\n"}{t.expected}</pre>
          </div>
        ))}
        {q.hints.slice(0, hintsShown).map((h, i) => (
          <p key={i} className="rounded bg-gray-800 p-2 text-sm text-gray-300">Hint {i + 1}: {h}</p>
        ))}
        {hintsShown < q.hints.length && (
          <button type="button" onClick={() => setHintsShown((n) => n + 1)} className="self-start rounded border border-gray-500 px-3 py-1 text-sm">
            Show hint ({hintsShown}/{q.hints.length})
          </button>
        )}
      </section>

      {/* RIGHT: the compiler */}
      <section className="flex min-h-0 flex-col gap-2 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={lang}
            onChange={(e) => {
              setLang(e.target.value);
              setResult(null);
              setMentor(null);
            }}
            className="rounded border border-gray-500 bg-transparent p-2 text-sm"
          >
            {q.languages.map((l) => (
              <option key={l} value={l}>{LABEL[l] ?? l}</option>
            ))}
          </select>
          <span className={`text-xs ${real ? "text-green-400" : "text-yellow-400"}`}>
            {real ? "Real execution in your browser" : "AI-evaluated: an estimate, not a real compiler"}
          </span>
          <button type="button" onClick={() => setPlain((p) => !p)} className="ml-auto text-xs text-gray-500 underline">
            {plain ? "Use code editor" : "Use plain editor"}
          </button>
        </div>

        <div className="h-72 overflow-hidden rounded border border-gray-700 lg:h-[50vh]">
          {plain ? (
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              className="h-full w-full resize-none bg-transparent p-3 font-mono text-sm"
            />
          ) : (
            <Editor
              height="100%"
              theme="vs-dark"
              language={MONACO[lang]}
              value={code}
              onChange={(v) => setCode(v ?? "")}
              options={{ minimap: { enabled: false }, fontSize: 14, scrollBeyondLastLine: false, tabSize: 4 }}
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onRun} disabled={busy !== null} className="rounded border border-gray-500 px-4 py-2 disabled:opacity-50">
            {busy === "run" ? "Running..." : "Run"}
          </button>
          <button type="button" onClick={onSubmit} disabled={busy !== null} className="rounded bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-50">
            {busy === "submit" ? "Submitting..." : "Submit"}
          </button>
          {note && <span className="text-sm text-gray-400">{note}</span>}
        </div>

        {error && <p className="text-sm text-red-400">{error}</p>}

        <div className="min-h-0 flex-1 overflow-y-auto">
          {result && (
            <div className="flex flex-col gap-2 rounded border border-gray-700 p-3 text-sm">
              <p className={`font-semibold ${failed ? "text-red-400" : "text-green-400"}`}>
                {!result.compiles ? "The code does not compile or run." : `${result.passed}/${result.total} tests passed`}
                <span className="ml-2 text-xs font-normal text-gray-400">
                  {result.evaluator === "execution" ? "(real execution)" : "(AI estimate)"}
                  {result.mode === "submit" ? " · saved" : ""}
                </span>
              </p>
              {result.compileError && <pre className="overflow-x-auto rounded bg-gray-800 p-2 text-xs">{result.compileError}</pre>}
              {result.summary && <p className="text-gray-400">What the AI saw: {result.summary}</p>}
              {result.tests.map((t) => (
                <div key={t.label} className="rounded border border-gray-800 p-2">
                  <p className={t.passed ? "text-green-400" : "text-red-400"}>
                    {t.passed ? "✓" : "✗"} {t.label}{t.hidden && " (details hidden)"}
                  </p>
                  {!t.hidden && !t.passed && (
                    <div className="mt-1 grid gap-1 text-xs text-gray-300">
                      {t.input !== undefined && <pre className="overflow-x-auto">Input: {t.input || "(none)"}</pre>}
                      <pre className="overflow-x-auto">Expected: {t.expected}</pre>
                      <pre className="overflow-x-auto">{t.error ? `Error: ${t.error}` : `Got: ${t.actual}`}</pre>
                    </div>
                  )}
                </div>
              ))}
              {failed && (
                <button type="button" onClick={onMentor} disabled={busy !== null} className="self-start rounded border border-blue-500 px-3 py-1 text-blue-300 disabled:opacity-50">
                  {busy === "mentor" ? "Thinking..." : "Ask the mentor for a hint"}
                </button>
              )}
              {mentor && (
                <div className="rounded bg-gray-800 p-3">
                  <p>{mentor.hint}</p>
                  {mentor.concept && <p className="mt-1 text-xs text-gray-400">Revise: {mentor.concept}</p>}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}