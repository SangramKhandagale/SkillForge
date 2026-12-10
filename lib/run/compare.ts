export function normalizeText(s: string): string {
  return s
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.replace(/\s+$/, ""))
    .join("\n")
    .replace(/\n+$/, "");
}

// SQL results are compared ignoring row order, unless the student's query has ORDER BY
export function outputsMatch(actual: string, expected: string, language: string, code: string): boolean {
  let a = normalizeText(actual);
  let e = normalizeText(expected);
  if (language === "sql" && !/\border\s+by\b/i.test(code)) {
    a = a.split("\n").sort().join("\n");
    e = e.split("\n").sort().join("\n");
  }
  return a === e;
}