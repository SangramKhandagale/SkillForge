import assert from "node:assert/strict";
import { buildPlan, type Candidate, type Prereq, type Level, type Emphasis } from "./planner";

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const COMMON = ["core", "common", "occasional", "rare"] as const;
const DIFF = ["easy", "medium", "hard"] as const;
const LEVELS: Level[] = ["fresher", "junior", "mid", "senior", "unknown"];
const SUBJECTS = ["dsa", "oop", "dbms-sql", "aptitude"];
const EMPH: (Emphasis | undefined)[] = ["low", "normal", "high", undefined];
let scenarios = 0;

for (let seed = 1; seed <= 40; seed++) {
  const r = rng(seed);
  const n = 20 + Math.floor(r() * 200);

  const candidates: Candidate[] = Array.from({ length: n }, (_, i) => ({
    topic_id: `t${i}`,
    topic_slug: `t${i}`,
    topic_name: `Topic ${i}`,
    subject_slug: SUBJECTS[i % SUBJECTS.length],
    commonness: COMMON[Math.floor(r() * 4)],
    difficulty: DIFF[Math.floor(r() * 3)],
    estimated_minutes: r() < 0.1 ? null : 10 + Math.floor(r() * 120),
    score: [40, 40, 60, 70, 90, 100][Math.floor(r() * 6)],
    order_key: String(Math.floor(r() * 1000)).padStart(4, "0"),
    subject_named: r() < 0.7,
  }));

  // prerequisites point to a lower index (no loops) and often cross subjects
  const prereqs: Prereq[] = [];
  for (let i = 1; i < n; i++) {
    if (r() < 0.5) prereqs.push({ topic_id: `t${i}`, prerequisite_id: `t${Math.floor(r() * i)}` });
  }

  const emphasis: Record<string, Emphasis | undefined> = {};
  for (const s of SUBJECTS) emphasis[s] = EMPH[Math.floor(r() * EMPH.length)];

  for (const [daysLeft, dailyMinutes] of [[1, 60], [2, 120], [7, 180], [20, 180], [30, 90], [90, 240]]) {
    const level = LEVELS[seed % LEVELS.length];
    const input = { candidates, prereqs, daysLeft, dailyMinutes, level, emphasis };
    const plan = buildPlan(input);
    scenarios++;

    // determinism
    assert.deepEqual(plan, buildPlan(input));

    const studyDays = daysLeft >= 3 ? daysLeft - 1 : daysLeft;
    const study = plan.days.filter((d) => d.tasks.some((t) => t.type === "learn_concept"));

    // never more days than the student has; no day over budget
    assert.ok(plan.days.length <= daysLeft, "too many days");
    assert.ok(study.length <= studyDays, "too many study days");
    for (const d of plan.days) assert.ok(d.minutes <= dailyMinutes, "day over budget");

    // every topic once; prerequisites always first, even across subjects
    const pos = new Map<string, number>();
    let k = 0;
    for (const d of study) for (const t of d.tasks) {
      assert.ok(!pos.has(t.topic_id!), "duplicate topic");
      pos.set(t.topic_id!, k++);
    }
    for (const p of prereqs) {
      if (pos.has(p.topic_id) && pos.has(p.prerequisite_id)) {
        assert.ok(pos.get(p.prerequisite_id)! < pos.get(p.topic_id)!, "prerequisite after dependent");
      }
    }

    // nothing lost
    assert.equal(pos.size + plan.leftOut.length, n, "topics lost");

    // the split adds up
    assert.equal(plan.split.reduce((s, x) => s + x.minutes, 0), plan.plannedMinutes, "split mismatch");

    // when there is at least a day per subject, no subject is starved
    if (studyDays >= SUBJECTS.length) {
      const present = new Set(candidates.map((c) => c.subject_slug));
      for (const s of present) {
        assert.ok(plan.split.some((x) => x.subject_slug === s), `subject ${s} got no time`);
      }
    }
  }
}

// weights: "high" gets about twice a normal subject, "low" gets about 40 percent
function twoSubjects(): Candidate[] {
  const out: Candidate[] = [];
  for (const s of ["A", "B"]) {
    for (let i = 0; i < 200; i++) {
      out.push({
        topic_id: `${s}${i}`, topic_slug: `${s}${i}`, topic_name: `${s} ${i}`, subject_slug: s,
        commonness: "core", difficulty: "easy", estimated_minutes: 30, score: 40,
        order_key: String(i).padStart(4, "0"), subject_named: true,
      });
    }
  }
  return out;
}
const minutesOf = (plan: ReturnType<typeof buildPlan>, s: string) =>
  plan.split.find((x) => x.subject_slug === s)!.minutes;

const high = buildPlan({ candidates: twoSubjects(), prereqs: [], daysLeft: 31, dailyMinutes: 180, level: "fresher", emphasis: { A: "high" } });
const ratioHigh = minutesOf(high, "A") / minutesOf(high, "B");
assert.ok(ratioHigh > 1.8 && ratioHigh < 2.2, `high ratio was ${ratioHigh}`);

const low = buildPlan({ candidates: twoSubjects(), prereqs: [], daysLeft: 31, dailyMinutes: 180, level: "fresher", emphasis: { B: "low" } });
const ratioLow = minutesOf(low, "A") / minutesOf(low, "B");
assert.ok(ratioLow > 2.2 && ratioLow < 2.8, `low ratio was ${ratioLow}`);

console.log(`All planner checks passed (${scenarios} scenarios, weights verified).`);