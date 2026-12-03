/**
 * In-house fuzzy scorer for the Spotlight palette (spec §6.4). Pure: no React, no network.
 *
 * Text is compared after normalisation (NFC, lower-case, `_ - .` as spaces, collapsed
 * whitespace, trimmed). Thai vowels and tone marks stay ordinary characters, so a
 * missing mark is one edit. Match ranges are half-open `[start, end)` offsets into the
 * ORIGINAL field text, mapped back through the normalisation.
 */

export interface FuzzyField { text: string; isId?: boolean }
/** `ranges` index into `fields[field].text`; empty for the typo and subsequence tiers. */
export interface FuzzyHit<T> { item: T; score: number; field: number; ranges: [number, number][] }
export interface FuzzyScore { score: number; field: number; ranges: [number, number][] }

const SCORE = {
  EXACT_ID: 1000,
  ID_PREFIX: 900,
  TITLE_PREFIX: 800,
  WORD_PREFIX: 750,
  SUBSTRING: 700,
  ALL_WORDS: 600,
  TYPO_BASE: 400,
  TYPO_PER_ERROR: 60,
  SUBSEQUENCE_BASE: 200,
  SUBSEQUENCE_PER_GAP: 5,
  SUBSEQUENCE_MIN: 50,
} as const;

const TYPO_MIN_QUERY = 4;
const SUBSEQUENCE_MIN_QUERY = 3;
/** Best score the typo and subsequence tiers can reach; a field already at least this good skips them. */
const TYPO_MAX_SCORE = SCORE.TYPO_BASE - SCORE.TYPO_PER_ERROR;

const SEPARATOR = /[\s_.-]/;
/** Printable ASCII: already NFC, lower-cases unit for unit. */
const ASCII = /^[ -~]*$/;
/**
 * A code point plus its trailing combining marks (Thai vowels/tone marks are \p{M}).
 * NFC per cluster matches whole-string NFC except for conjoining Hangul jamo, which
 * this site's Thai/English text does not use.
 */
const CLUSTER = /\P{M}\p{M}*|\p{M}+/gu;
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

interface Normalized {
  text: string;
  /** Original offset where normalized code unit i starts. */
  starts: number[];
  /** Original offset (exclusive) where normalized code unit i ends. */
  ends: number[];
}

function normalizeWithMap(original: string): Normalized {
  let text = '';
  const starts: number[] = [];
  const ends: number[] = [];
  // Appends normalized code unit `ch` that came from original[start, end).
  const append = (ch: string, start: number, end: number): void => {
    if (SEPARATOR.test(ch)) {
      if (text.length === 0 || text[text.length - 1] === ' ') return;
      text += ' ';
    } else {
      text += ch;
    }
    starts.push(start);
    ends.push(end);
  };

  if (ASCII.test(original)) {
    // Fast path: no clusters to find, no NFC to apply.
    const lower = original.toLowerCase();
    for (let i = 0; i < lower.length; i += 1) append(lower[i], i, i + 1);
  } else {
    // Normalise per cluster so each output unit knows where it came from.
    for (const match of original.matchAll(CLUSTER)) {
      const clusterStart = match.index;
      const clusterEnd = clusterStart + match[0].length;
      const norm = match[0].normalize('NFC').toLowerCase();
      // Same length: map unit to unit. Otherwise every unit spans the whole cluster.
      const oneToOne = norm.length === match[0].length;
      for (let i = 0; i < norm.length; i += 1) {
        if (oneToOne) append(norm[i], clusterStart + i, clusterStart + i + 1);
        else append(norm[i], clusterStart, clusterEnd);
      }
    }
  }

  if (text.endsWith(' ')) {
    text = text.slice(0, -1);
    starts.pop();
    ends.pop();
  }
  return { text, starts, ends };
}

export function normalize(text: string): string {
  return normalizeWithMap(text).text;
}

function maxErrorsFor(length: number): number {
  if (length < 4) return 0;
  if (length < 8) return 1;
  return 2;
}

// Reused OSA rows: the scorer is synchronous, so module-level buffers are safe.
let rowPrev2 = new Int32Array(0);
let rowPrev = new Int32Array(0);
let rowCur = new Int32Array(0);

/**
 * Optimal string alignment distance between `a` and `b[from, from + len)`, or
 * `limit + 1` once it is certain to exceed `limit`. Iterative, three rolling rows.
 */
function osaDistance(a: string, b: string, from: number, len: number, limit: number): number {
  const n = a.length;
  if (rowCur.length < len + 1) {
    const size = Math.max(len + 1, rowCur.length * 2, 64);
    rowPrev2 = new Int32Array(size);
    rowPrev = new Int32Array(size);
    rowCur = new Int32Array(size);
  }
  for (let j = 0; j <= len; j += 1) rowPrev[j] = j;
  for (let i = 1; i <= n; i += 1) {
    rowCur[0] = i;
    let rowMin = i;
    const ai = a.charCodeAt(i - 1);
    for (let j = 1; j <= len; j += 1) {
      const bj = b.charCodeAt(from + j - 1);
      // Plain comparisons, not Math.min: this is the hot loop.
      let d = rowPrev[j - 1] + (ai === bj ? 0 : 1);
      const deletion = rowPrev[j] + 1;
      if (deletion < d) d = deletion;
      const insertion = rowCur[j - 1] + 1;
      if (insertion < d) d = insertion;
      if (i > 1 && j > 1 && ai === b.charCodeAt(from + j - 2) && a.charCodeAt(i - 2) === bj) {
        const transposition = rowPrev2[j - 2] + 1;
        if (transposition < d) d = transposition;
      }
      rowCur[j] = d;
      if (d < rowMin) rowMin = d;
    }
    if (rowMin > limit) return limit + 1;
    const recycled = rowPrev2;
    rowPrev2 = rowPrev;
    rowPrev = rowCur;
    rowCur = recycled;
  }
  return rowPrev[len];
}

/** Fewest edits between the query and any window of its length -1, +0 or +1 in the field. */
function bestTypoDistance(query: string, field: string, maxErrors: number): number {
  let best = maxErrors + 1;
  const q = query.length;
  for (let len = q - 1; len <= q + 1; len += 1) {
    if (len < 1 || len > field.length) continue;
    for (let from = 0; from + len <= field.length; from += 1) {
      const d = osaDistance(query, field, from, len, best - 1);
      if (d < best) {
        best = d;
        if (best === 0) return 0;
      }
    }
  }
  return best;
}

/** Fewest skipped characters between the first and last matched character, or -1 if no match. */
function bestSubsequenceGap(query: string, field: string): number {
  let best = -1;
  const first = query[0];
  for (let start = field.indexOf(first); start !== -1; start = field.indexOf(first, start + 1)) {
    let pos = start;
    let qi = 1;
    while (qi < query.length) {
      pos = field.indexOf(query[qi], pos + 1);
      if (pos === -1) break;
      qi += 1;
    }
    if (qi < query.length) break; // no later start can complete the match either
    const gap = pos - start + 1 - query.length;
    if (best === -1 || gap < best) best = gap;
    if (best === 0) break;
  }
  return best;
}

function mergeRanges(ranges: [number, number][]): [number, number][] {
  const sorted = [...ranges].sort((x, y) => x[0] - y[0]);
  const merged: [number, number][] = [];
  for (const range of sorted) {
    const last = merged.at(-1);
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([range[0], range[1]]);
  }
  return merged;
}

function toOriginal(norm: Normalized, start: number, end: number): [number, number] {
  return [norm.starts[start], norm.ends[end - 1]];
}

interface FieldScore { score: number; ranges: [number, number][] }

function scoreField(query: string, queryWords: string[], field: FuzzyField, floor: number): FieldScore | null {
  const norm = normalizeWithMap(field.text);
  const text = norm.text;
  if (text.length === 0) return null;
  const whole = (): [number, number][] => [toOriginal(norm, 0, query.length)];

  if (field.isId) {
    if (text === query) return { score: SCORE.EXACT_ID, ranges: whole() };
    if (text.startsWith(query)) return { score: SCORE.ID_PREFIX, ranges: whole() };
  }
  if (text.startsWith(query)) return { score: SCORE.TITLE_PREFIX, ranges: whole() };

  const at = text.indexOf(query);
  if (at !== -1) {
    for (let i = at; i !== -1; i = text.indexOf(query, i + 1)) {
      if (text[i - 1] === ' ') {
        return { score: SCORE.WORD_PREFIX, ranges: [toOriginal(norm, i, i + query.length)] };
      }
    }
    return { score: SCORE.SUBSTRING, ranges: [toOriginal(norm, at, at + query.length)] };
  }

  if (queryWords.length >= 2) {
    const ranges: [number, number][] = [];
    for (const word of queryWords) {
      const i = text.indexOf(word);
      if (i === -1) break;
      ranges.push(toOriginal(norm, i, i + word.length));
    }
    if (ranges.length === queryWords.length) return { score: SCORE.ALL_WORDS, ranges: mergeRanges(ranges) };
  }

  if (floor >= TYPO_MAX_SCORE) return null; // another field already beats anything below

  if (query.length >= TYPO_MIN_QUERY) {
    const maxErrors = maxErrorsFor(query.length);
    const errors = bestTypoDistance(query, text, maxErrors);
    if (errors <= maxErrors) return { score: SCORE.TYPO_BASE - SCORE.TYPO_PER_ERROR * errors, ranges: [] };
  }

  if (query.length >= SUBSEQUENCE_MIN_QUERY) {
    const gap = bestSubsequenceGap(query, text);
    if (gap !== -1) {
      const score = Math.max(SCORE.SUBSEQUENCE_MIN, SCORE.SUBSEQUENCE_BASE - SCORE.SUBSEQUENCE_PER_GAP * gap);
      return { score, ranges: [] };
    }
  }
  return null;
}

function scoreNormalized(query: string, queryWords: string[], fields: FuzzyField[]): FuzzyScore | null {
  let best: FuzzyScore | null = null;
  for (let index = 0; index < fields.length; index += 1) {
    const hit = scoreField(query, queryWords, fields[index], best?.score ?? 0);
    if (hit && (!best || hit.score > best.score)) best = { score: hit.score, field: index, ranges: hit.ranges };
  }
  return best;
}

/** Best tier over all fields; ties go to the earlier field. `null` when nothing matches or the query is blank. */
export function scoreFields(query: string, fields: FuzzyField[]): FuzzyScore | null {
  const q = normalize(query);
  if (q.length === 0) return null;
  return scoreNormalized(q, q.split(' '), fields);
}

/**
 * Matching items ordered by score (descending), then `tieBreak`, then the shorter
 * first-field text, then that text's natural order.
 */
export function rank<T>(
  query: string,
  items: readonly T[],
  fields: (item: T) => FuzzyField[],
  tieBreak?: (a: T, b: T) => number,
  limit = Infinity,
): FuzzyHit<T>[] {
  const q = normalize(query);
  if (q.length === 0) return [];
  const words = q.split(' ');
  const hits: { hit: FuzzyHit<T>; primary: string }[] = [];
  for (const item of items) {
    const itemFields = fields(item);
    const scored = scoreNormalized(q, words, itemFields);
    if (scored) hits.push({ hit: { item, ...scored }, primary: itemFields[0]?.text ?? '' });
  }
  hits.sort((a, b) =>
    b.hit.score - a.hit.score
    || (tieBreak ? tieBreak(a.hit.item, b.hit.item) : 0)
    || a.primary.length - b.primary.length
    || collator.compare(a.primary, b.primary));
  return hits.slice(0, limit).map((entry) => entry.hit);
}
