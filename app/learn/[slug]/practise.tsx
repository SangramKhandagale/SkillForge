"use client";

import { useEffect,useRef, useState, useTransition } from "react";
import { reportQuestion, submitAnswer, type AnswerResult } from "../actions";
import Md from "./md";

export type PracticeQuestion = {
  id: string;
  type: string;
  title: string;
  body: string;
  difficulty: string;
  verified: boolean;
  options: { id: string; text: string }[];
  hints: string[];
};

function QuestionCard({ q, index }: { q: PracticeQuestion; index: number }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [hintsShown, setHintsShown] = useState(0);
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reported, setReported] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const startedAt = useRef(0);
useEffect(() => {
  startedAt.current = Date.now();
}, []);

  const isMcq = q.type === "mcq";
  const answered = result?.ok === true;

  function submit() {
    setError(null);
    startTransition(async () => {
      const res = await submitAnswer({
        questionId: q.id,
        optionId: selected,
        text,
        hintsUsed: hintsShown,
        seconds: startedAt.current ? Math.round((Date.now() - startedAt.current) / 1000) : 0,
      });
      if (!res.ok) setError(res.error ?? "Something went wrong.");
      else setResult(res);
    });
  }

  function tryAgain() {
    setResult(null);
    setSelected(null);
    startedAt.current = Date.now();
  }

  function report() {
    const reason = window.prompt("What is wrong with this question?");
    if (!reason) return;
    startTransition(async () => {
      const res = await reportQuestion(q.id, reason);
      setReported(res.ok ? "Thanks, we will check it." : res.error ?? "Could not send.");
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded border border-gray-600 p-4">
      <div className="flex items-center justify-between gap-2 text-xs text-gray-400">
        <span>
          Q{index + 1} · {q.difficulty}
        </span>
        {q.verified && <span className="rounded bg-green-900 px-2 py-0.5 text-green-300">Reviewed</span>}
      </div>

      <Md text={q.body} />

      {isMcq ? (
        <div className="flex flex-col gap-2">
          {q.options.map((o) => {
            const isCorrect = answered && result?.correctOptionId === o.id;
            const isWrongPick = answered && selected === o.id && !isCorrect;
            return (
              <button
                key={o.id}
                type="button"
                disabled={answered}
                onClick={() => setSelected(o.id)}
                className={`rounded border p-3 text-left ${
                  isCorrect
                    ? "border-green-500 bg-green-900/40"
                    : isWrongPick
                    ? "border-red-500 bg-red-900/40"
                    : selected === o.id
                    ? "border-blue-500"
                    : "border-gray-600"
                }`}
              >
                {o.text}
              </button>
            );
          })}
        </div>
      ) : (
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={answered}
          rows={5}
          maxLength={4000}
          placeholder="Write your answer here..."
          className="rounded border border-gray-500 bg-transparent p-3"
        />
      )}

      {q.hints.slice(0, hintsShown).map((h, i) => (
        <p key={i} className="rounded bg-gray-800 p-2 text-sm text-gray-300">
          Hint {i + 1}: {h}
        </p>
      ))}

      {error && <p className="text-sm text-red-400">{error}</p>}

      {answered && (
        <div className="rounded border border-gray-700 p-3 text-sm">
          {isMcq && (
            <p className={result?.correct ? "font-semibold text-green-400" : "font-semibold text-red-400"}>
              {result?.correct ? "Correct!" : "Not quite."}
            </p>
          )}
          {!isMcq && <p className="font-semibold text-blue-300">Model answer (compare with yours):</p>}
          {result?.explanation && <Md text={result.explanation} />}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {!answered && (
          <button
            type="button"
            onClick={submit}
            disabled={pending || (isMcq ? !selected : text.trim().length < 10)}
            className="rounded bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
          >
            {pending ? "Checking..." : isMcq ? "Check answer" : "Show model answer"}
          </button>
        )}
        {answered && isMcq && !result?.correct && (
          <button type="button" onClick={tryAgain} className="rounded border border-gray-500 px-4 py-2">
            Try again
          </button>
        )}
        {!answered && hintsShown < q.hints.length && (
          <button
            type="button"
            onClick={() => setHintsShown((n) => n + 1)}
            className="rounded border border-gray-500 px-4 py-2"
          >
            Show hint ({hintsShown}/{q.hints.length})
          </button>
        )}
        <button type="button" onClick={report} className="ml-auto text-xs text-gray-500 underline">
          Report a mistake
        </button>
      </div>
      {reported && <p className="text-xs text-gray-400">{reported}</p>}
    </div>
  );
}

export default function Practice({ questions }: { questions: PracticeQuestion[] }) {
  return (
    <div className="flex flex-col gap-4">
      {questions.map((q, i) => (
        <QuestionCard key={q.id} q={q} index={i} />
      ))}
    </div>
  );
}