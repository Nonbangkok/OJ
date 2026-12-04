import { compileStatementSource, renderStatementMath, StatementError } from '@oj/statement-renderer';
import { Parser } from 'htmlparser2';
import { LESSON_HEADING_ID_MAX_LENGTH, LESSON_HEADING_ID_PREFIX, LESSON_LIMITS, LESSON_PROBLEM_ID_PATTERN } from '../constants/lessons';

/**
 * Lesson Markdown → stored HTML (spec §4, D3/D4).
 *
 * The body goes through the same compiler + sanitizer as problem statements
 * (`@oj/statement-renderer`), which throws on anything it does not allow, so
 * an unsafe lesson fails the import instead of being silently altered.
 *
 * Lesson directives are not Markdown: before compiling, each directive line is
 * replaced by a random placeholder paragraph, and after sanitizing, each
 * placeholder is swapped for fixed markup this module writes itself. Author
 * text never reaches an attribute except a problem id (checked against
 * LESSON_PROBLEM_ID_PATTERN) and titles (HTML-escaped), so the sanitizer stays
 * the boundary for everything the author wrote.
 *
 *   :::hint [title]          … :::   <details data-lesson="hint">
 *   :::solution [problemId]  … :::   <details data-lesson="solution">
 *   :::note [title]          … :::   <aside data-lesson="callout" data-tone="note">
 *   :::warning [title]       … :::   <aside data-lesson="callout" data-tone="warning">
 *   :::tabs                  … :::   <div data-lesson="code-tabs">  (fenced code blocks inside)
 *   :::problem <problemId>           <div data-lesson="problem" data-problem="…"></div>
 *
 * Images are written as `![alt](assets/name.png)` and must be declared assets
 * of the lesson; the stored HTML keeps the `{{ASSET_BASE}}/name` placeholder
 * that the client resolves to the lesson's asset route.
 */

export class LessonContentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LessonContentError';
  }
}

export interface LessonTocEntry {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface RenderedLesson {
  html: string;
  toc: LessonTocEntry[];
  /** Problem ids named by :::problem / :::solution, in order of appearance. */
  problemRefs: string[];
}

type DirectiveKind = 'hint' | 'solution' | 'note' | 'warning' | 'tabs' | 'problem';

const OPEN_DIRECTIVE = /^:::(hint|solution|note|warning|tabs|problem)(?:[ \t]+(.*?))?[ \t]*$/;
const CLOSE_DIRECTIVE = /^:::[ \t]*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const MAX_DIRECTIVE_TITLE = 120;

const escapeHtml = (value: string): string => value
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#039;');

function reservePrefix(source: string): string {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = `OJLESSONTOKEN${Math.random().toString(36).slice(2)}N`;
    if (!source.includes(candidate)) return candidate;
  }
  throw new LessonContentError('Could not reserve a directive placeholder');
}

function checkProblemId(value: string | undefined, line: number, required: boolean): string | undefined {
  if (!value) {
    if (required) throw new LessonContentError(`Line ${line}: :::problem needs a problem id`);
    return undefined;
  }
  if (!LESSON_PROBLEM_ID_PATTERN.test(value)) {
    throw new LessonContentError(`Line ${line}: "${value}" is not a valid problem id`);
  }
  return value;
}

function checkTitle(value: string | undefined, line: number): string | undefined {
  if (!value) return undefined;
  if (value.length > MAX_DIRECTIVE_TITLE) {
    throw new LessonContentError(`Line ${line}: directive title is longer than ${MAX_DIRECTIVE_TITLE} characters`);
  }
  return value;
}

interface Preprocessed {
  markdown: string;
  replacements: Map<string, string>;
  problemRefs: string[];
}

function preprocess(source: string): Preprocessed {
  const prefix = reservePrefix(source);
  const replacements = new Map<string, string>();
  const problemRefs: string[] = [];
  const stack: Array<{ kind: DirectiveKind; line: number }> = [];
  const out: string[] = [];
  let fence: string | null = null;
  let counter = 0;

  const placeholder = (html: string): void => {
    const token = `${prefix}${counter}X`;
    counter += 1;
    replacements.set(token, html);
    out.push('', token, '');
  };

  const lines = source.split(/\r?\n/);
  lines.forEach((raw, index) => {
    const lineNo = index + 1;
    const fenceMatch = FENCE.exec(raw);
    if (fence !== null) {
      if (fenceMatch && fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length
        && raw.trim() === fenceMatch[1]) {
        fence = null;
      }
      out.push(raw);
      return;
    }
    if (fenceMatch) {
      fence = fenceMatch[1];
      out.push(raw);
      return;
    }
    if (!raw.startsWith(':::') && raw.trimStart().startsWith(':::')) {
      throw new LessonContentError(`Line ${lineNo}: a directive must start at the beginning of a line`);
    }
    if (!raw.startsWith(':::')) {
      // Author-facing image shorthand: ](assets/name) → declared statement asset.
      out.push(raw.replaceAll('](assets/', ']({{ASSET_BASE}}/'));
      return;
    }

    if (CLOSE_DIRECTIVE.test(raw)) {
      const open = stack.pop();
      if (!open) throw new LessonContentError(`Line ${lineNo}: ::: closes nothing`);
      placeholder(open.kind === 'hint' || open.kind === 'solution' ? '</div></details>'
        : open.kind === 'tabs' ? '</div>' : '</aside>');
      return;
    }

    const match = OPEN_DIRECTIVE.exec(raw);
    if (!match) throw new LessonContentError(`Line ${lineNo}: unknown directive "${raw.trim().slice(0, 40)}"`);
    const kind = match[1] as DirectiveKind;
    const argument = match[2]?.trim() || undefined;

    if (kind === 'problem') {
      const id = checkProblemId(argument, lineNo, true)!;
      problemRefs.push(id);
      placeholder(`<div data-lesson="problem" data-problem="${id}"></div>`);
      return;
    }
    if (stack.length >= LESSON_LIMITS.MAX_DIRECTIVE_DEPTH) {
      throw new LessonContentError(`Line ${lineNo}: directives nest deeper than ${LESSON_LIMITS.MAX_DIRECTIVE_DEPTH}`);
    }
    stack.push({ kind, line: lineNo });
    switch (kind) {
      case 'hint': {
        const title = checkTitle(argument, lineNo) ?? 'Hint';
        placeholder(`<details data-lesson="hint"><summary>${escapeHtml(title)}</summary><div data-lesson="body">`);
        break;
      }
      case 'solution': {
        const id = checkProblemId(argument, lineNo, false);
        if (id) problemRefs.push(id);
        placeholder(`<details data-lesson="solution"${id ? ` data-problem="${id}"` : ''}>`
          + '<summary>Solution</summary><div data-lesson="body">');
        break;
      }
      case 'tabs':
        if (argument) throw new LessonContentError(`Line ${lineNo}: :::tabs takes no argument`);
        placeholder('<div data-lesson="code-tabs">');
        break;
      default: {
        const title = checkTitle(argument, lineNo);
        placeholder(`<aside data-lesson="callout" data-tone="${kind}">`
          + (title ? `<p data-lesson="callout-title">${escapeHtml(title)}</p>` : ''));
      }
    }
  });

  if (fence !== null) throw new LessonContentError('A fenced code block is not closed');
  const unclosed = stack.pop();
  if (unclosed) throw new LessonContentError(`Line ${unclosed.line}: :::${unclosed.kind} is not closed`);
  return { markdown: out.join('\n'), replacements, problemRefs };
}

/** TeX symbols that read better as their Unicode character in a plain-text heading. */
const TEX_SYMBOLS: Readonly<Record<string, string>> = {
  cdot: '·', times: '×', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠',
  to: '→', rightarrow: '→', leftarrow: '←', infty: '∞', ldots: '…', dots: '…', cdots: '…',
  bmod: 'mod', pmod: 'mod', mid: '|', sqrt: '√', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉',
  // Sizing commands only change how big the next bracket is drawn.
  left: '', right: '', big: '', Big: '', bigg: '', Bigg: '',
  bigl: '', bigr: '', Bigl: '', Bigr: '', biggl: '', biggr: '', Biggl: '', Biggr: '',
};

/** Commands whose one argument is the text to keep: `\text{if}` → `if`, `\mathbb{N}` → `N`. */
const TEX_TEXT_COMMAND = /\\(?:text|textbf|textit|mathrm|mathit|mathbf|mathbb|mathcal|mathsf|mathtt|operatorname|overline|underline|hat|bar|vec)\s*\{([^{}]*)\}/g;
/** `\sqrt{x}` and `\sqrt[3]{x}`. */
const TEX_SQRT = /\\sqrt\s*(?:\[([^\]{}]*)\])?\s*\{([^{}]*)\}/g;
/** `\frac{a}{b}`, and the brace-less `\frac12` / `\frac{n}2`. */
const TEX_FRAC = /\\[dt]?frac\s*(?:\{([^{}]*)\}|([A-Za-z0-9]))\s*(?:\{([^{}]*)\}|([A-Za-z0-9]))/g;
const TEX_BINOM = /\\binom\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g;
/** A superscript or subscript group: `2^{k}` → `2^k`, `a_{i-1}` → `a_(i-1)`. */
const TEX_SCRIPT = /([\^_])\s*\{([^{}]*)\}/g;
/** `\left.` / `\right.` draw no bracket at all. */
const TEX_EMPTY_DELIMITER = /\\(?:left|right|[bB]igg?[lr]?)\s*\./g;
/** Private-use stand-ins for escaped braces while grouping braces are removed. */
const OPEN_BRACE = '\uE000';
const CLOSE_BRACE = '\uE001';

/** One operand of a fraction, root or script, bracketed unless it is a single word or number: `n+1` → `(n+1)`. */
const texOperand = (value: string): string => {
  const trimmed = value.trim();
  return /^[\p{L}\p{N}.√∛∜]*$/u.test(trimmed) ? trimmed : `(${trimmed})`;
};

const rootSign = (index: string | undefined): string => {
  const trimmed = index?.trim();
  if (!trimmed) return '√';
  if (trimmed === '3') return '∛';
  if (trimmed === '4') return '∜';
  return `√[${trimmed}]`;
};

/**
 * Plain text of a TeX source for the table of contents: `3^{13} \bmod 7` →
 * `3^13 mod 7`, `O(N \log N)` → `O(N log N)`, `\frac{\sqrt{n}}{2}` → `√n/2`.
 * Not a TeX renderer — it keeps the source readable, which is all a TOC entry
 * needs. Heading ids are built from this text, so changing it changes ids.
 */
export function texToPlainText(tex: string): string {
  let text = tex
    .replace(/\\\{/g, OPEN_BRACE).replace(/\\\}/g, CLOSE_BRACE)
    .replace(/\\([$%&#_])/g, '$1')
    .replace(TEX_EMPTY_DELIMITER, ' ');
  // Innermost groups first, repeated until nothing changes, so nested groups resolve too.
  // Every pass that changes the text removes at least one brace, so the loop ends.
  for (let previous = ''; previous !== text;) {
    previous = text;
    text = text
      .replace(TEX_TEXT_COMMAND, ' $1 ')
      .replace(TEX_SQRT, (_whole, index: string | undefined, body: string) => `${rootSign(index)}${texOperand(body)}`)
      .replace(TEX_FRAC, (_whole, top: string | undefined, topChar: string | undefined, bottom: string | undefined, bottomChar: string | undefined) => (
        ` ${texOperand(top ?? topChar ?? '')}/${texOperand(bottom ?? bottomChar ?? '')} `))
      .replace(TEX_BINOM, (_whole, n: string, k: string) => ` C(${n.trim()}, ${k.trim()}) `)
      .replace(TEX_SCRIPT, (_whole, mark: string, body: string) => `${mark}${texOperand(body)}`);
  }
  return text
    .replace(/\\([A-Za-z]+)/g, (_whole, name: string) => ` ${TEX_SYMBOLS[name] ?? name} `)
    .replace(/\\[,;:! ]|\\\\|~/g, ' ')
    .replace(/[{}]/g, '')
    .replaceAll(OPEN_BRACE, '{').replaceAll(CLOSE_BRACE, '}')
    .replace(/\s+/g, ' ')
    .replace(/([([⌊⌈√∛∜]) /g, '$1')
    .replace(/ ([)\],^_⌋⌉])/g, '$1')
    .trim();
}

/**
 * Visible text of a rendered heading. KaTeX writes each formula twice — MathML
 * (with the TeX source in an annotation) and the `katex-html` glyph tree — so
 * the text is read with a parser: the formula becomes its TeX source and the
 * glyph tree is skipped whole, however deeply its spans nest.
 */
export function headingText(innerHtml: string): string {
  const parts: string[] = [];
  const stack: Array<'tex' | 'skip' | 'plain'> = [];
  let tex = 0;
  let skip = 0;
  const parser = new Parser({
    onopentag(name, attributes) {
      // A line break separates words even though it holds no text.
      if (name === 'br' && skip === 0 && tex === 0) parts.push(' ');
      const classes = (attributes.class ?? '').split(/\s+/);
      const kind = name === 'annotation' && attributes.encoding === 'application/x-tex' ? 'tex'
        : classes.includes('katex-mathml') || classes.includes('katex-html') ? 'skip' : 'plain';
      stack.push(kind);
      if (kind === 'tex') tex += 1;
      if (kind === 'skip') skip += 1;
    },
    ontext(value) {
      if (tex > 0) parts.push(` ${texToPlainText(value)} `);
      else if (skip === 0) parts.push(value);
    },
    onclosetag() {
      const kind = stack.pop();
      if (kind === 'tex') tex -= 1;
      if (kind === 'skip') skip -= 1;
    },
  }, { decodeEntities: true });
  parser.write(innerHtml);
  parser.end();
  return parts.join('').replace(/\s+/g, ' ').trim();
}

/**
 * Section id from heading text: `LESSON_HEADING_ID_PREFIX`, then lowercase
 * letters (Thai included), digits and single dashes, so a link to a section
 * survives headings added above it. The prefix keeps it apart from the page's
 * own element ids (`root`, `learn-tracks`, …), which a heading such as
 * "Root" would otherwise copy; repeats get `-2`, `-3`, ….
 */
export function headingSlug(text: string): string {
  const slug = text.normalize('NFC').toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  const body = Array.from(slug).slice(0, LESSON_HEADING_ID_MAX_LENGTH).join('').replace(/-+$/, '') || 'section';
  return `${LESSON_HEADING_ID_PREFIX}${body}`;
}

function addHeadingIds(html: string): { html: string; toc: LessonTocEntry[] } {
  const toc: LessonTocEntry[] = [];
  const used = new Set<string>();
  const withIds = html.replace(/<h([23])((?:\s[^>]*)?)>([\s\S]*?)<\/h\1>/g, (_whole, level: string, attributes: string, inner: string) => {
    const text = headingText(inner);
    const base = headingSlug(text);
    let id = base;
    for (let n = 2; used.has(id); n += 1) id = `${base}-${n}`;
    used.add(id);
    toc.push({ id, text, level: Number(level) as 2 | 3 });
    return `<h${level} id="${escapeHtml(id)}"${attributes}>${inner}</h${level}>`;
  });
  return { html: withIds, toc };
}

/** Render one lesson body. Throws LessonContentError with an author-facing message. */
export function renderLessonMarkdown(source: string, assetNames: readonly string[]): RenderedLesson {
  if (typeof source !== 'string' || source.includes('\0')) {
    throw new LessonContentError('Lesson must be text without null bytes');
  }
  if (Buffer.byteLength(source, 'utf8') > LESSON_LIMITS.MAX_MARKDOWN_BYTES) {
    throw new LessonContentError(`Lesson exceeds ${LESSON_LIMITS.MAX_MARKDOWN_BYTES} bytes`);
  }
  const { markdown, replacements, problemRefs } = preprocess(source);

  let html: string;
  try {
    html = compileStatementSource(markdown, assetNames);
  } catch (error) {
    if (error instanceof StatementError) throw new LessonContentError(error.message);
    throw error;
  }

  for (const [token, markup] of replacements) {
    const paragraph = new RegExp(`<p>\\s*${token}\\s*</p>`);
    if (!paragraph.test(html)) {
      throw new LessonContentError('A directive must start at the beginning of a line outside lists, quotes and tables');
    }
    html = html.replace(paragraph, () => markup);
  }

  try {
    html = renderStatementMath(html);
  } catch (error) {
    if (error instanceof StatementError) throw new LessonContentError(error.message);
    throw error;
  }

  const withToc = addHeadingIds(html);
  return { html: withToc.html, toc: withToc.toc, problemRefs };
}
