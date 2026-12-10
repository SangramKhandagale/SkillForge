export type RunOut = { output: string; error: string | null; ms: number };

const PYODIDE_URL = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js";
const SQLJS_BASE = "https://cdn.jsdelivr.net/npm/sql.js@1.10.3/dist/";

const WORKER_SRC = `
importScripts("${PYODIDE_URL}");
var py = null;
loadPyodide().then(function (p) { py = p; self.postMessage({ type: "ready" }); })
  .catch(function (e) { self.postMessage({ type: "init-error", message: String(e) }); });
self.onmessage = function (e) {
  var d = e.data;
  var results = [];
  for (var i = 0; i < d.inputs.length; i++) {
    var out = [];
    var lines = d.inputs[i].replace(/\\r\\n/g, "\\n").replace(/\\n$/, "").split("\\n");
    var idx = 0;
    var t0 = Date.now();
    var err = null;
    try {
      py.setStdout({ batched: function (s) { out.push(s); } });
      py.setStderr({ batched: function (s) {} });
      py.setStdin({ stdin: function () { return idx < lines.length ? lines[idx++] : undefined; } });
      py.runPython(d.code, { globals: py.toPy({ __name__: "__main__" }) });
    } catch (ex) {
      var m = String(ex && ex.message ? ex.message : ex).trim().split("\\n");
      err = m[m.length - 1];
    }
    results.push({ output: out.join("\\n"), error: err, ms: Date.now() - t0 });
  }
  self.postMessage({ type: "result", id: d.id, results: results });
};
`;

let worker: Worker | null = null;
let readyPromise: Promise<void> | null = null;
let seq = 0;
const pending = new Map<number, (r: RunOut[]) => void>();

function killWorker() {
  worker?.terminate();
  worker = null;
  readyPromise = null;
  pending.clear();
}

function startWorker(): Promise<void> {
  if (readyPromise) return readyPromise;
  const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: "text/javascript" }));
  const w = new Worker(url);
  worker = w;
  readyPromise = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      killWorker();
      reject(new Error("Python took too long to load. Check your internet and try again."));
    }, 90000);
    w.onmessage = (e: MessageEvent) => {
      const m = e.data;
      if (m.type === "ready") {
        clearTimeout(timer);
        resolve();
      } else if (m.type === "init-error") {
        clearTimeout(timer);
        killWorker();
        reject(new Error("Could not load Python: " + m.message));
      } else if (m.type === "result") {
        pending.get(m.id)?.(m.results as RunOut[]);
        pending.delete(m.id);
      }
    };
    w.onerror = () => {
      clearTimeout(timer);
      killWorker();
      reject(new Error("The Python worker crashed. Try again."));
    };
  });
  return readyPromise;
}

export async function runPython(code: string, inputs: string[]): Promise<RunOut[]> {
  await startWorker();
  const id = ++seq;
  const limit = Math.min(60000, 5000 * inputs.length + 2000);
  return new Promise<RunOut[]>((resolve) => {
    const timer = setTimeout(() => {
      killWorker();
      resolve(inputs.map(() => ({ output: "", error: "Time limit exceeded (possible infinite loop).", ms: limit })));
    }, limit);
    pending.set(id, (r) => {
      clearTimeout(timer);
      resolve(r);
    });
    worker!.postMessage({ id, code, inputs });
  });
}

type SqlJs = { Database: new () => SqlDb };
type SqlDb = {
  exec: (sql: string) => { columns: string[]; values: unknown[][] }[];
  close: () => void;
};
let sqlPromise: Promise<SqlJs> | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load the SQL engine. Check your internet."));
    document.head.appendChild(s);
  });
}

function getSql(): Promise<SqlJs> {
  if (!sqlPromise) {
    sqlPromise = (async () => {
      await loadScript(SQLJS_BASE + "sql-wasm.js");
      const init = (window as unknown as { initSqlJs: (c: { locateFile: (f: string) => string }) => Promise<SqlJs> }).initSqlJs;
      return init({ locateFile: (f) => SQLJS_BASE + f });
    })().catch((e) => {
      sqlPromise = null;
      throw e;
    });
  }
  return sqlPromise;
}

export async function runSql(setup: string, query: string, extras: string[]): Promise<RunOut[]> {
  const SQL = await getSql();
  return extras.map((extra) => {
    const t0 = performance.now();
    const db = new SQL.Database();
    try {
      db.exec(setup);
      if (extra.trim()) db.exec(extra);
      const sets = db.exec(query);
      const last = sets[sets.length - 1];
      const rows = last ? last.values.map((r) => r.map((v) => (v === null ? "NULL" : String(v))).join("|")) : [];
      return { output: rows.join("\n"), error: null, ms: Math.round(performance.now() - t0) };
    } catch (e) {
      return { output: "", error: e instanceof Error ? e.message : String(e), ms: Math.round(performance.now() - t0) };
    } finally {
      db.close();
    }
  });
}