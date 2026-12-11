"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

export type ProblemItem = {
  id: string;
  title: string;
  difficulty: string;
  topic: string;
  topicSlug: string;
  category: "dsa" | "sql";
  languages: string[];
  solved: boolean;
};

const COLOR: Record<string, string> = { easy: "text-green-400", medium: "text-yellow-400", hard: "text-red-400" };
const box = "rounded border border-gray-500 bg-transparent p-2 text-sm";

export default function ProblemList({ items, initialTopic }: { items: ProblemItem[]; initialTopic: string }) {
  const [cat, setCat] = useState("all");
  const [diff, setDiff] = useState("all");
  const [status, setStatus] = useState("all");
  const [text, setText] = useState("");
  const [topic, setTopic] = useState(initialTopic);

  const shown = useMemo(
    () =>
      items.filter(
        (i) =>
          (cat === "all" || i.category === cat) &&
          (diff === "all" || i.difficulty === diff) &&
          (status === "all" || (status === "solved") === i.solved) &&
          (!topic || i.topicSlug === topic) &&
          (!text || (i.title + " " + i.topic).toLowerCase().includes(text.toLowerCase()))
      ),
    [items, cat, diff, status, text, topic]
  );
  const solvedCount = items.filter((i) => i.solved).length;

  return (
    <>
      <p className="text-sm text-gray-400">{solvedCount} of {items.length} solved</p>
      <div className="flex flex-wrap gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search..." className={box} />
        <select value={cat} onChange={(e) => setCat(e.target.value)} className={box}>
          <option value="all">DSA and SQL</option>
          <option value="dsa">DSA</option>
          <option value="sql">SQL</option>
        </select>
        <select value={diff} onChange={(e) => setDiff(e.target.value)} className={box}>
          <option value="all">Any difficulty</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={box}>
          <option value="all">All</option>
          <option value="solved">Solved</option>
          <option value="unsolved">Unsolved</option>
        </select>
        {topic && (
          <button onClick={() => setTopic("")} className={box}>Topic filter ✕</button>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="text-gray-400">No problems match. Try clearing a filter.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-gray-800 rounded border border-gray-700">
          {shown.map((i) => (
            <li key={i.id}>
              <Link href={`/practice/${i.id}`} className="flex items-center gap-3 p-3 hover:bg-gray-900">
                <span className={i.solved ? "text-green-400" : "text-gray-600"}>{i.solved ? "✓" : "○"}</span>
                <span className="flex-1">{i.title}</span>
                <span className="hidden text-xs text-gray-500 sm:inline">{i.topic}</span>
                <span className="text-xs uppercase text-gray-400">{i.category}</span>
                <span className={`w-16 text-right text-xs ${COLOR[i.difficulty] ?? ""}`}>{i.difficulty}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}