import { readFileSync } from "node:fs";

for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
  if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
}

const host = process.env.JUDGE0_HOST!;
const headers = {
  "Content-Type": "application/json",
  "x-rapidapi-key": process.env.JUDGE0_API_KEY!,
  "x-rapidapi-host": host,
};
const enc = (s: string) => Buffer.from(s, "utf8").toString("base64");
const dec = (s: string | null | undefined) => (s ? Buffer.from(s, "base64").toString("utf8") : "");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Lang = { id: number; name: string };

async function run(label: string, lang: Lang | undefined, code: string) {
  if (!lang) return console.log(label, "-> no matching language found");
  const create = await fetch(
    `https://${host}/submissions?base64_encoded=true&wait=false&fields=*`,
    { method: "POST", headers, body: JSON.stringify({ language_id: lang.id, source_code: enc(code), stdin: "" }) }
  );
  if (!create.ok) return console.log(label, "-> create failed", create.status, (await create.text()).slice(0, 200));
  const { token } = await create.json();

  for (let i = 0; i < 20; i++) {
    await sleep(1000);
    const res = await fetch(`https://${host}/submissions/${token}?base64_encoded=true&fields=*`, { headers });
    const d = await res.json();
    if (d.status && d.status.id > 2) {
      const out = dec(d.stdout) || dec(d.stderr) || dec(d.compile_output) || d.message || "";
      return console.log(`${label} [${lang.id} ${lang.name}] -> ${d.status.description}: ${JSON.stringify(out.trim())}`);
    }
  }
  console.log(label, "-> timed out waiting");
}

async function main() {
  const res = await fetch(`https://${host}/languages`, { headers });
  if (!res.ok) return console.log("languages failed", res.status, (await res.text()).slice(0, 200));
  const langs = (await res.json()) as Lang[];
  console.log("Languages found:", langs.length);
  for (const l of langs.filter((x) => /python|^c[ (]|c\+\+|java|sql/i.test(x.name))) console.log(" ", l.id, l.name);

  const pick = (re: RegExp) => langs.find((l) => re.test(l.name));
  await run("python", pick(/^python \(3/i), 'print("hello from python")');
  await run("c", pick(/^c \(gcc/i), '#include <stdio.h>\nint main(){printf("hello from c");return 0;}');
  await run("cpp", pick(/^c\+\+ \(gcc/i), '#include <iostream>\nint main(){std::cout<<"hello from cpp";return 0;}');
  await run("java", pick(/^java/i), 'public class Main { public static void main(String[] a){ System.out.println("hello from java"); } }');
  await run("sql", pick(/sqlite/i), "CREATE TABLE t(x INT); INSERT INTO t VALUES (1),(2); SELECT SUM(x) FROM t;");
}
main().catch((e) => console.error(e));