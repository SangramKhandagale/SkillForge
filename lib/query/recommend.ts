export type Reco = { fast: number; recommended: number; relaxed: number };

// pure function: same input, same output
export function recommendDays(coreMinutes: number, dailyMinutes: number): Reco {
  const usable = Math.max(15, dailyMinutes) * 0.85; // leave slack for revision and bad days
  const studyDays = Math.max(1, Math.ceil(coreMinutes / usable));
  const recommended = Math.min(120, Math.max(3, studyDays + 1)); // +1 revision day
  const fast = Math.max(3, Math.round(recommended * 0.6));
  const relaxed = Math.min(180, Math.round(recommended * 1.5));
  return { fast, recommended, relaxed };
}

export function recommendHours(coreMinutes: number): number {
  return coreMinutes < 600 ? 120 : 180; // minutes per day
}