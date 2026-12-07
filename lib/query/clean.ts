// Layer 1: plain-code cleaning. No AI.
export function cleanQueryText(input: string): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ") // control characters
    .replace(/https?:\/\/\S+/g, " ") // links
    .replace(/\S+@\S+\.\S+/g, " ") // emails
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 6000);
}