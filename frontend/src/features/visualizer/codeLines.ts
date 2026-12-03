/**
 * Line lookup for an algorithm's displayed C++: the returned function gives the 1-based line of the
 * first line containing `needle`, searching from line `from` (1-based). A needle the code lacks throws,
 * so a lesson edit that drops a traced line fails at import instead of highlighting the wrong line.
 */
export function lineFinder(code: string, name: string): (needle: string, from?: number) => number {
  const lines = code.split('\n');
  return (needle, from = 1) => {
    for (let i = from - 1; i < lines.length; i++) if (lines[i].includes(needle)) return i + 1;
    throw new Error(`${name} code is missing: ${needle}`);
  };
}
