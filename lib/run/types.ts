export type TestView = {
  label: string;
  hidden: boolean;
  passed: boolean;
  input?: string;
  expected?: string;
  actual?: string;
  error?: string | null;
};

export type CodeResult = {
  evaluator: "execution" | "ai";
  mode: "run" | "submit";
  compiles: boolean;
  compileError?: string;
  passed: number;
  total: number;
  tests: TestView[];
  summary?: string;
};

export type CodeResponse = { ok: true; result: CodeResult } | { ok: false; error: string };