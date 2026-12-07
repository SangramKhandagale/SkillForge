export type Commonness = "core" | "common" | "occasional" | "rare";
export type Difficulty = "easy" | "medium" | "hard";
export type Level = "fresher" | "junior" | "mid" | "senior" | "unknown";
export type Emphasis = "low" | "normal" | "high";

export type Candidate = {
  topic_id: string;
  topic_slug: string;
  topic_name: string;
  subject_slug: string;
  commonness: Commonness;
  difficulty: Difficulty;
  estimated_minutes: number | null;
  score: number;
  order_key: string;
  subject_named: boolean;
};
export type Prereq = { topic_id: string; prerequisite_id: string };

export type PlanTask = {
  type: "learn_concept" | "revision";
  topic_id: string | null;
  topic_name: string;
  subject_slug: string | null;
  minutes: number;
};
export type PlanDay = { day: number; tasks: PlanTask[]; minutes: number };
export type SubjectShare = { subject_slug: string; minutes: number; topics: number; days: number };
export type Plan = {
  days: PlanDay[];
  leftOut: { topic_name: string; commonness: Commonness; subject_slug: string }[];
  budgetMinutes: number;
  plannedMinutes: number;
  spareDays: number;
  split: SubjectShare[];
};

type Item = Candidate & { minutes: number };

const COMMON_RANK: Record<Commonness, number> = { core: 0, common: 1, occasional: 2, rare: 3 };
const EMPHASIS_MULT: Record<Emphasis, number> = { low: 0.4, normal: 1, high: 2 };
const DIFFICULTY_ORDER: Record<Level, Difficulty[]> = {
  fresher: ["easy", "medium", "hard"],
  unknown: ["easy", "medium", "hard"],
  junior: ["easy", "medium", "hard"],
  mid: ["medium", "hard", "easy"],
  senior: ["hard", "medium", "easy"],
};

const cmpStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// decides WHAT gets in when time is short: named topics, core, level-fit difficulty, syllabus order
function selectComparator(level: Level) {
  const order = DIFFICULTY_ORDER[level];
  const tier = (i: Item) => (i.score >= 90 ? 0 : 1);
  return (a: Item, b: Item) =>
    tier(a) - tier(b) ||
    COMMON_RANK[a.commonness] - COMMON_RANK[b.commonness] ||
    order.indexOf(a.difficulty) - order.indexOf(b.difficulty) ||
    b.score - a.score ||
    cmpStr(a.order_key, b.order_key) ||
    cmpStr(a.topic_name, b.topic_name) ||
    cmpStr(a.topic_id, b.topic_id);
}

// decides the ORDER inside a subject: textbook order
const syllabusCmp = (a: Item, b: Item) =>
  cmpStr(a.order_key, b.order_key) || cmpStr(a.topic_name, b.topic_name) || cmpStr(a.topic_id, b.topic_id);

// prerequisites first (Kahn), syllabus order among the ready ones
function topoOrder(list: Item[], preds: Map<string, string[]>): Item[] {
  const byId = new Map(list.map((i) => [i.topic_id, i]));
  const indeg = new Map<string, number>(list.map((i) => [i.topic_id, 0]));
  const out = new Map<string, string[]>();
  for (const it of list) {
    for (const p of preds.get(it.topic_id) ?? []) {
      if (!byId.has(p) || p === it.topic_id) continue;
      indeg.set(it.topic_id, (indeg.get(it.topic_id) ?? 0) + 1);
      const l = out.get(p) ?? [];
      l.push(it.topic_id);
      out.set(p, l);
    }
  }
  const ready = list.filter((i) => indeg.get(i.topic_id) === 0);
  const result: Item[] = [];
  while (ready.length > 0) {
    ready.sort(syllabusCmp);
    const next = ready.shift()!;
    result.push(next);
    for (const c of out.get(next.topic_id) ?? []) {
      const left = (indeg.get(c) ?? 0) - 1;
      indeg.set(c, left);
      if (left === 0) ready.push(byId.get(c)!);
    }
  }
  if (result.length < list.length) {
    const done = new Set(result.map((r) => r.topic_id));
    result.push(...list.filter((i) => !done.has(i.topic_id)).sort(syllabusCmp));
  }
  return result;
}

// give every subject a floor of one day, then share the rest by weight (water-filling)
function allocate(
  subjects: { slug: string; weight: number; demand: number }[],
  budget: number,
  daily: number
): Map<string, number> {
  const quota = new Map<string, number>(subjects.map((s) => [s.slug, 0]));
  let remaining = budget;
  const byWeight = [...subjects].sort((a, b) => b.weight - a.weight || cmpStr(a.slug, b.slug));
  for (const s of byWeight) {
    const f = Math.min(s.demand, daily, remaining);
    quota.set(s.slug, f);
    remaining -= f;
  }
  let active = subjects.filter((s) => quota.get(s.slug)! < s.demand - 0.5);
  while (remaining > 0.5 && active.length > 0) {
    const totalW = active.reduce((sum, s) => sum + s.weight, 0);
    let spent = 0;
    for (const s of active) {
      const share = (remaining * s.weight) / totalW;
      const give = Math.min(share, s.demand - quota.get(s.slug)!);
      quota.set(s.slug, quota.get(s.slug)! + give);
      spent += give;
    }
    remaining -= spent;
    active = active.filter((s) => quota.get(s.slug)! < s.demand - 0.5);
    if (spent < 0.5) break;
  }
  return quota;
}

export function buildPlan(input: {
  candidates: Candidate[];
  prereqs: Prereq[];
  daysLeft: number;
  dailyMinutes: number;
  level: Level;
  emphasis?: Record<string, Emphasis | undefined>;
}): Plan {
  const daily = Math.min(1440, Math.max(15, Math.floor(input.dailyMinutes)));
  const daysLeft = Math.max(1, Math.floor(input.daysLeft));
  const emphasis = input.emphasis ?? {};
  const reserveRevision = daysLeft >= 3;
  const studyDays = reserveRevision ? daysLeft - 1 : daysLeft;
  const budget = studyDays * daily;
  const selCmp = selectComparator(input.level);

  // one row per topic, strongest match; a topic never takes more than one day
  const best = new Map<string, Candidate>();
  for (const c of input.candidates) {
    const e = best.get(c.topic_id);
    if (!e || c.score > e.score) best.set(c.topic_id, c);
  }
  const items: Item[] = [...best.values()]
    .map((c) => ({ ...c, minutes: Math.min(daily, Math.max(10, c.estimated_minutes ?? 30)) }))
    .sort(selCmp);
  const byId = new Map(items.map((i) => [i.topic_id, i]));

  const preds = new Map<string, string[]>();
  for (const p of input.prereqs) {
    if (p.topic_id === p.prerequisite_id || !byId.has(p.topic_id) || !byId.has(p.prerequisite_id)) continue;
    const l = preds.get(p.topic_id) ?? [];
    l.push(p.prerequisite_id);
    preds.set(p.topic_id, l);
  }
  const sameSubjectPreds = (id: string) =>
    (preds.get(id) ?? []).filter((p) => byId.get(p)!.subject_slug === byId.get(id)!.subject_slug);

  // group by subject, with weights
  const subjectMap = new Map<string, Item[]>();
  for (const it of items) {
    const l = subjectMap.get(it.subject_slug) ?? [];
    l.push(it);
    subjectMap.set(it.subject_slug, l);
  }
  const weights = new Map<string, number>();
  for (const [slug, list] of subjectMap) {
    const named = list.some((i) => i.subject_named);
    const strong = list.filter((i) => i.score >= 60).length;
    const base = named ? 3 : strong >= 3 ? 1 : 0.5;
    weights.set(slug, base * EMPHASIS_MULT[emphasis[slug] ?? "normal"]);
  }
  const quotas = allocate(
    [...subjectMap].map(([slug, list]) => ({
      slug,
      weight: weights.get(slug)!,
      demand: list.reduce((s, i) => s + i.minutes, 0),
    })),
    budget,
    daily
  );

  // select: each subject within its quota, then spare time goes to the best of the rest
  const selected = new Set<string>();
  const closureOf = (id: string): Item[] => {
    const out: Item[] = [];
    const seen = new Set<string>();
    const stack = [id];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      if (seen.has(cur) || selected.has(cur)) continue;
      seen.add(cur);
      out.push(byId.get(cur)!);
      for (const p of sameSubjectPreds(cur)) stack.push(p);
    }
    return out;
  };
  const addWithClosure = (it: Item, usedNow: number, limit: number): number | null => {
    if (selected.has(it.topic_id)) return null;
    const need = closureOf(it.topic_id);
    const cost = need.reduce((s, x) => s + x.minutes, 0);
    if (usedNow + cost > limit + 1e-6) return null;
    for (const n of need) selected.add(n.topic_id);
    return cost;
  };

  let usedTotal = 0;
  for (const [slug, list] of subjectMap) {
    let used = 0;
    const quota = quotas.get(slug) ?? 0;
    for (const it of list) {
      const c = addWithClosure(it, used, quota);
      if (c !== null) used += c;
    }
    usedTotal += used;
  }
  for (const it of items) {
    const c = addWithClosure(it, usedTotal, budget);
    if (c !== null) usedTotal += c;
  }

  // schedule: subject blocks, alternating by remaining share, prerequisites always first
  const schedule = (sel: Item[]): PlanDay[] => {
    const selIds = new Set(sel.map((s) => s.topic_id));
    const predsIn = new Map<string, string[]>();
    for (const s of sel) predsIn.set(s.topic_id, (preds.get(s.topic_id) ?? []).filter((p) => selIds.has(p)));

    const grouped = new Map<string, Item[]>();
    for (const s of sel) {
      const l = grouped.get(s.subject_slug) ?? [];
      l.push(s);
      grouped.set(s.subject_slug, l);
    }
    const lists = new Map<string, Item[]>();
    const total = new Map<string, number>();
    const rem = new Map<string, number>();
    for (const [slug, l] of grouped) {
      lists.set(slug, topoOrder(l, predsIn));
      const m = l.reduce((s, i) => s + i.minutes, 0);
      total.set(slug, m);
      rem.set(slug, m);
    }

    const placed = new Set<string>();
    const days: PlanDay[] = [];
    let left = sel.length;
    const place = (slug: string, idx: number, day: PlanDay) => {
      const [it] = lists.get(slug)!.splice(idx, 1);
      day.tasks.push({
        type: "learn_concept",
        topic_id: it.topic_id,
        topic_name: it.topic_name,
        subject_slug: it.subject_slug,
        minutes: it.minutes,
      });
      day.minutes += it.minutes;
      placed.add(it.topic_id);
      rem.set(slug, rem.get(slug)! - it.minutes);
      left--;
    };

    while (left > 0) {
      const day: PlanDay = { day: days.length + 1, tasks: [], minutes: 0 };
      const order = [...lists.keys()]
        .filter((k) => lists.get(k)!.length > 0)
        .sort(
          (a, b) =>
            rem.get(b)! / total.get(b)! - rem.get(a)! / total.get(a)! ||
            (weights.get(b) ?? 0) - (weights.get(a) ?? 0) ||
            cmpStr(a, b)
        );
      for (const slug of order) {
        const list = lists.get(slug)!;
        while (day.minutes < daily) {
          const room = daily - day.minutes;
          const idx = list.findIndex(
            (it) => it.minutes <= room && (predsIn.get(it.topic_id) ?? []).every((p) => placed.has(p))
          );
          if (idx < 0) break;
          place(slug, idx, day);
        }
      }
      if (day.tasks.length === 0) {
        // safety net for a prerequisite loop: place something so we always finish
        const slug = order[0];
        place(slug, 0, day);
      }
      days.push(day);
    }
    return days;
  };

  let sel = items.filter((i) => selected.has(i.topic_id)); // stays sorted by selCmp
  let days = schedule(sel);

  // padding at day ends can need an extra day: drop the lowest priority topics until it fits,
  // but never the last remaining topic of a subject
  while (days.length > studyDays && sel.length > 0) {
    const overflow = days.length - studyDays;
    const target = overflow > 1 ? (overflow - 1) * daily : 0;
    let dropped = 0;
    do {
      const counts = new Map<string, number>();
      for (const s of sel) counts.set(s.subject_slug, (counts.get(s.subject_slug) ?? 0) + 1);
      let victim = sel.length - 1;
      for (let i = sel.length - 1; i >= 0; i--) {
        if ((counts.get(sel[i].subject_slug) ?? 0) >= 2) {
          victim = i;
          break;
        }
      }
      dropped += sel[victim].minutes;
      sel = sel.filter((_, i) => i !== victim);
    } while (dropped < target && sel.length > 0);
    days = schedule(sel);
  }

  const splitMap = new Map<string, { minutes: number; topics: number }>();
  for (const d of days) {
    for (const t of d.tasks) {
      if (!t.subject_slug) continue;
      const e = splitMap.get(t.subject_slug) ?? { minutes: 0, topics: 0 };
      e.minutes += t.minutes;
      e.topics += 1;
      splitMap.set(t.subject_slug, e);
    }
  }
  const split: SubjectShare[] = [...splitMap]
    .map(([subject_slug, v]) => ({
      subject_slug,
      minutes: v.minutes,
      topics: v.topics,
      days: Math.round((v.minutes / daily) * 10) / 10,
    }))
    .sort((a, b) => b.minutes - a.minutes || cmpStr(a.subject_slug, b.subject_slug));

  const plannedMinutes = days.reduce((s, d) => s + d.minutes, 0);
  const spareDays = Math.max(0, studyDays - days.length);
  const keptIds = new Set(sel.map((s) => s.topic_id));

  if (reserveRevision && days.length > 0) {
    days.push({
      day: days.length + 1,
      minutes: daily,
      tasks: [
        { type: "revision", topic_id: null, topic_name: "Revision and self-test", subject_slug: null, minutes: daily },
      ],
    });
  }

  return {
    days,
    leftOut: items
      .filter((i) => !keptIds.has(i.topic_id))
      .map((l) => ({ topic_name: l.topic_name, commonness: l.commonness, subject_slug: l.subject_slug })),
    budgetMinutes: budget,
    plannedMinutes,
    spareDays,
    split,
  };
}