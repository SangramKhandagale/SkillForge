import { readFileSync } from "node:fs";
import { extractPdfText } from "../lib/pdf/extract";

const file = process.argv[2];
if (!file) throw new Error("Usage: npx tsx scripts/test-pdf.ts path/to/file.pdf");

extractPdfText(new Uint8Array(readFileSync(file))).then((r) => {
  if (!r.ok) return console.log("FAILED:", r.error);
  console.log(`OK: ${r.pages} page(s), ${r.text.length} characters\n`);
  console.log(r.text.slice(0, 600));
});