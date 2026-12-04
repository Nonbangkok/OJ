import { headingSlug, headingText, LessonContentError, renderLessonMarkdown, texToPlainText } from '../../services/lessonMarkdown';

const lesson = [
  '## ทำไมต้อง prefix sum',
  '',
  'ถ้าต้องหาผลรวมช่วงบ่อย ๆ บวกใหม่ทุกรอบช้าแน่นอน เราเตรียมไว้ก่อนดีกว่า $P_i = P_{i-1} + a_i$',
  '',
  ':::note ลองคิดก่อนนะ',
  'ใช้ `long long` ด้วยล่ะ',
  ':::',
  '',
  ':::tabs',
  '```cpp',
  'P[i] = P[i - 1] + a[i];',
  '```',
  '```python',
  'P[i] = P[i - 1] + a[i]',
  '```',
  ':::',
  '',
  ':::problem P0142',
  '',
  ':::hint',
  'ลองนึกถึง P[r] - P[l-1] ดูสิ',
  ':::',
  '',
  ':::solution P0150',
  '### โค้ดเต็ม',
  '```cpp',
  'cout << P[r] - P[l - 1];',
  '```',
  ':::',
  '',
  '![รูปอธิบาย](assets/prefix-1.png)',
].join('\n');

describe('renderLessonMarkdown', () => {
  it('turns directives into fixed data-lesson markup and keeps code blocks', () => {
    const { html, problemRefs } = renderLessonMarkdown(lesson, ['prefix-1.png']);

    expect(html).toContain('<aside data-lesson="callout" data-tone="note"><p data-lesson="callout-title">ลองคิดก่อนนะ</p>');
    expect(html).toContain('<div data-lesson="code-tabs">');
    expect(html).toContain('class="language-cpp"');
    expect(html).toContain('class="language-python"');
    expect(html).toContain('<div data-lesson="problem" data-problem="P0142"></div>');
    expect(html).toContain('<details data-lesson="hint"><summary>Hint</summary><div data-lesson="body">');
    expect(html).toContain('<details data-lesson="solution" data-problem="P0150"><summary>Solution</summary>');
    expect(html).toContain('src="{{ASSET_BASE}}/prefix-1.png"');
    expect(html).not.toMatch(/OJLESSONTOKEN/);
    expect(problemRefs).toEqual(['P0142', 'P0150']);
  });

  it('renders math outside code and leaves code untouched', () => {
    const { html } = renderLessonMarkdown('ผลรวมคือ $a+b$\n\n```cpp\nint x = 1; // $not math$\n```', []);
    expect(html).toContain('class="katex"');
    expect(html).toContain('// $not math$');
  });

  it('gives h2/h3 headings ids from their text and builds the table of contents', () => {
    const { html, toc } = renderLessonMarkdown('## นิยาม\n\nข้อความ\n\n### โค้ด & ตัวอย่าง\n\n#### ไม่นับ', []);
    expect(html).toContain('<h2 id="sec-นิยาม">นิยาม</h2>');
    expect(html).toContain('<h3 id="sec-โค้ด-ตัวอย่าง">');
    expect(toc).toEqual([
      { id: 'sec-นิยาม', text: 'นิยาม', level: 2 },
      { id: 'sec-โค้ด-ตัวอย่าง', text: 'โค้ด & ตัวอย่าง', level: 3 },
    ]);
  });

  it('keeps a section id when a heading is added above it, and numbers repeats', () => {
    const before = renderLessonMarkdown('## ไอเดีย\n\n## โค้ด', []).toc.map((entry) => entry.id);
    const after = renderLessonMarkdown('## เกริ่นนำ\n\n## ไอเดีย\n\n## โค้ด\n\n## โค้ด\n\n## โค้ด', []).toc.map((entry) => entry.id);
    expect(before).toEqual(['sec-ไอเดีย', 'sec-โค้ด']);
    expect(after).toEqual(['sec-เกริ่นนำ', 'sec-ไอเดีย', 'sec-โค้ด', 'sec-โค้ด-2', 'sec-โค้ด-3']);
  });

  it('makes ids safe and bounded whatever the heading says', () => {
    const { html, toc } = renderLessonMarkdown(`## "quoted" <b>bold</b> _x_\n\n## !!!\n\n## ${'ยาว'.repeat(60)}`, []);
    expect(toc[0].id).toBe('sec-quoted-bold-x');
    expect(toc[1].id).toBe('sec-section');
    expect(Array.from(toc[2].id).length).toBeLessThanOrEqual('sec-'.length + 80);
    expect(toc.every((entry) => /^sec-[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$/u.test(entry.id))).toBe(true);
    expect(html).not.toMatch(/id="[^"]*[<>&'_]/);
  });

  // The page has its own ids without "_" (index.html's root, LearnHome's learn-tracks): a heading must not copy one.
  it('keeps heading ids apart from the page\'s own element ids', () => {
    const { toc } = renderLessonMarkdown('## Root\n\n## Learn tracks\n\n## Loading page', []);
    expect(toc.map((entry) => entry.id)).toEqual(['sec-root', 'sec-learn-tracks', 'sec-loading-page']);
  });

  // Headings from the real lessons (CP-Author lessons/, audit 2026-12-03 B1): the old regex cut the formula.
  it.each([
    ['## Prim แบบ $O(N^2)$ สำหรับกราฟหนาแน่น', 'Prim แบบ O(N^2) สำหรับกราฟหนาแน่น'],
    ['## ลองไล่มือ: $3^{13} \\bmod 7$', 'ลองไล่มือ: 3^13 mod 7'],
    ['## ทำไมถึงเป็น $O(\\log N)$', 'ทำไมถึงเป็น O(log N)'],
    ['## กฎ $10^8$ ต่อวินาที', 'กฎ 10^8 ต่อวินาที'],
    ['### Dijkstra แบบ $O((N + M) \\log N)$', 'Dijkstra แบบ O((N + M) log N)'],
    ['## เซต $\\{1, 2\\}$ กับ $\\frac{n}{2}$ และ $a_{i} \\le b$', 'เซต {1, 2} กับ n/2 และ a_i ≤ b'],
    ['## ใช้ `long long` & $\\text{mod}$', 'ใช้ long long & mod'],
  ])('reads the TOC text of %j from the formula source', (source, text) => {
    const { html, toc } = renderLessonMarkdown(source, []);
    expect(toc).toEqual([expect.objectContaining({ text })]);
    expect(html).toContain('class="katex"');
  });

  it('ignores directive-looking lines inside fenced code', () => {
    const { html } = renderLessonMarkdown('```\n:::hint\n```', []);
    expect(html).toContain(':::hint');
    expect(html).not.toContain('data-lesson');
  });

  it('escapes directive titles', () => {
    const { html } = renderLessonMarkdown(':::hint <img src=x onerror=alert(1)>\nข้อความ\n:::', []);
    expect(html).toContain('<summary>&lt;img src=x onerror=alert(1)&gt;</summary>');
    expect(html).not.toContain('<img src=x');
  });

  it.each([
    [':::hint\nไม่ได้ปิด', ':::hint is not closed'],
    [':::', 'closes nothing'],
    [':::quiz\n:::', 'unknown directive'],
    [':::problem', 'needs a problem id'],
    [':::problem ../../etc', 'not a valid problem id'],
    [':::solution "x"\n:::', 'not a valid problem id'],
    [':::tabs cpp\n:::', 'takes no argument'],
    [':::hint\n:::hint\n:::hint\n:::hint\n:::\n:::\n:::\n:::', 'nest deeper'],
    ['```cpp\nint x;', 'not closed'],
    ['- item\n\n  :::problem P1\n', 'must start at the beginning of a line'],
  ])('rejects bad directives: %j', (source, message) => {
    expect(() => renderLessonMarkdown(source, [])).toThrow(LessonContentError);
    expect(() => renderLessonMarkdown(source, [])).toThrow(message);
  });

  it('ends a list before a directive that follows it', () => {
    const { html } = renderLessonMarkdown('- item\n:::problem P0001', []);
    expect(html).toMatch(/<\/ul>\s*<div data-lesson="problem" data-problem="P0001"><\/div>/);
  });

  it('rejects unsafe HTML through the statement sanitizer', () => {
    expect(() => renderLessonMarkdown('<script>alert(1)</script>', [])).toThrow(LessonContentError);
    expect(() => renderLessonMarkdown('<div onclick="x()">hi</div>', [])).toThrow(LessonContentError);
    expect(() => renderLessonMarkdown('[x](javascript:alert(1))', [])).toThrow(LessonContentError);
  });

  it('rejects images that are not declared assets', () => {
    expect(() => renderLessonMarkdown('![x](assets/missing.png)', ['other.png'])).toThrow(LessonContentError);
  });

  it('rejects oversized lessons', () => {
    expect(() => renderLessonMarkdown('ก'.repeat(80_000), [])).toThrow('exceeds');
  });
});

describe('texToPlainText / headingText / headingSlug', () => {
  it('turns TeX into readable text', () => {
    expect(texToPlainText('O(N \\log N)')).toBe('O(N log N)');
    expect(texToPlainText('a \\times b \\cdot c')).toBe('a × b · c');
    expect(texToPlainText('\\sum_{i=1}^{n} a_i')).toBe('sum_(i=1)^n a_i');
  });

  it('resolves nested groups, roots, floors and sizing commands', () => {
    expect(texToPlainText('\\frac{\\sqrt{n}}{2}')).toBe('√n/2');
    expect(texToPlainText('\\frac{n + 1}{2}')).toBe('(n + 1)/2');
    expect(texToPlainText('O(\\sqrt{N})')).toBe('O(√N)');
    expect(texToPlainText('\\lfloor n/2 \\rfloor')).toBe('⌊n/2⌋');
    expect(texToPlainText('\\lceil \\log_2 N \\rceil')).toBe('⌈log_2 N⌉');
    expect(texToPlainText('\\left( a \\right)')).toBe('(a)');
    expect(texToPlainText('x \\in \\mathbb{N}')).toBe('x in N');
  });

  it('keeps scripts, roots and fractions grouped as written', () => {
    expect(texToPlainText('\\frac{N^{2}}{2}')).toBe('(N^2)/2');
    expect(texToPlainText('\\frac{2^{k}}{2}')).toBe('(2^k)/2');
    expect(texToPlainText('\\sqrt{x^{2}+1}')).toBe('√(x^2+1)');
    expect(texToPlainText('O(\\sqrt{N \\log_{2} N})')).toBe('O(√(N log_2 N))');
    expect(texToPlainText('P_{i-1}')).toBe('P_(i-1)');
    expect(texToPlainText('\\sqrt[3]{n+1}')).toBe('∛(n+1)');
    expect(texToPlainText('\\sqrt[k]{n}')).toBe('√[k]n');
    expect(texToPlainText('\\frac12 + \\frac{n}2')).toBe('1/2 + n/2');
    expect(texToPlainText('\\frac{a}{b}\\frac{c}{d}')).toBe('a/b c/d');
    expect(texToPlainText('\\left. \\frac{df}{dx} \\right|_{x=0}')).toBe('df/dx |_(x=0)');
    expect(texToPlainText('\\bigg( a \\mid b \\bigg)')).toBe('(a | b)');
    expect(texToPlainText('\\binom{n}{k}')).toBe('C(n, k)');
  });

  it('ends on unbalanced braces', () => {
    expect(texToPlainText('\\frac{a}{b')).toBe('frac ab');
    expect(texToPlainText('}}}{{{')).toBe('');
  });

  it('keeps words apart across a line break in a heading', () => {
    expect(headingText('a<br>b')).toBe('a b');
  });

  it('skips the KaTeX glyph tree however deeply it nests', () => {
    const inner = 'ก <span class="katex"><span class="katex-mathml"><math><semantics><mi>x</mi>'
      + '<annotation encoding="application/x-tex">x^{2}</annotation></semantics></math></span>'
      + '<span class="katex-html" aria-hidden="true"><span><span><span>x</span></span></span><span>2</span></span></span> ข';
    expect(headingText(inner)).toBe('ก x^2 ข');
  });

  it('decodes entities in plain heading text', () => {
    expect(headingText('A &amp; B &lt;x&gt; <code>c</code>')).toBe('A & B <x> c');
    expect(headingSlug('A & B <x> c')).toBe('sec-a-b-x-c');
  });
});
