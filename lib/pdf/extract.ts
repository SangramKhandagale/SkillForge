import { extractText, getDocumentProxy } from "unpdf";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_PAGES = 15;
const MAX_CHARS = 12000;

export type PdfResult =
  | { ok: true; text: string; pages: number }
  | { ok: false; error: string };

export async function extractPdfText(bytes: Uint8Array): Promise<PdfResult> {
  if (bytes.byteLength === 0) return { ok: false, error: "The file is empty." };
  if (bytes.byteLength > MAX_BYTES) return { ok: false, error: "The PDF is larger than 5 MB." };

  // check the real file header, not just the file name
  const header = new TextDecoder().decode(bytes.slice(0, 5));
  if (header !== "%PDF-") return { ok: false, error: "That file is not a PDF." };

  try {
    const pdf = await getDocumentProxy(bytes);
    if (pdf.numPages > MAX_PAGES) {
      return { ok: false, error: `The PDF has ${pdf.numPages} pages. The limit is ${MAX_PAGES}.` };
    }
    const { text } = await extractText(pdf, { mergePages: true });
    const clean = (Array.isArray(text) ? text.join("\n") : text).trim();
    if (clean.length < 100) {
      return {
        ok: false,
        error: "This looks like a scanned PDF (images, not text). Please paste the text instead.",
      };
    }
    return { ok: true, text: clean.slice(0, MAX_CHARS), pages: pdf.numPages };
  } catch {
    return { ok: false, error: "We could not read that PDF. It may be damaged or password protected." };
  }
}