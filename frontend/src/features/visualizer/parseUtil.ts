/** Normalize CRLF, trim trailing whitespace per line, drop trailing blank lines. Interior blanks stay so indexes are 1-based user lines. */
export function splitLines(text: string): string[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/\s+$/, ''));
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

export function tokens(line: string): string[] {
  return line.split(/\s+/).filter((t) => t !== '');
}

/** Parses a plain decimal integer within [min, max]; anything else (floats, exponents, junk) is null. */
export function parseIntStrict(token: string, { min, max }: { min: number; max: number }): number | null {
  if (!/^[+-]?\d+$/.test(token)) return null;
  const n = Number(token);
  if (!Number.isSafeInteger(n) || n < min || n > max) return null;
  return n;
}
