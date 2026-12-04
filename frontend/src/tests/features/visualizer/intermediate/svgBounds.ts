/** Shared by the W4 renderer tests: every drawn primitive must sit inside the svg's viewBox. */
const GLYPH = 0.62; // average glyph width / font size, generous for the mono face

export function svgBoundsViolations(svg: Element, fontSize = 13): string[] {
  const [, , W, H] = (svg.getAttribute('viewBox') ?? '').split(' ').map(Number);
  const out: string[] = [];
  const num = (el: Element, a: string): number => Number(el.getAttribute(a) ?? 0);
  const check = (what: string, x0: number, y0: number, x1: number, y1: number) => {
    if (x0 < -0.5 || y0 < -0.5 || x1 > W + 0.5 || y1 > H + 0.5) out.push(`${what}: [${x0}, ${y0}] - [${x1}, ${y1}] outside ${W}x${H}`);
  };
  svg.querySelectorAll('rect').forEach((el) => check('rect', num(el, 'x'), num(el, 'y'), num(el, 'x') + num(el, 'width'), num(el, 'y') + num(el, 'height')));
  svg.querySelectorAll('line').forEach((el) =>
    check('line', Math.min(num(el, 'x1'), num(el, 'x2')), Math.min(num(el, 'y1'), num(el, 'y2')), Math.max(num(el, 'x1'), num(el, 'x2')), Math.max(num(el, 'y1'), num(el, 'y2'))));
  svg.querySelectorAll('circle').forEach((el) =>
    check('circle', num(el, 'cx') - num(el, 'r'), num(el, 'cy') - num(el, 'r'), num(el, 'cx') + num(el, 'r'), num(el, 'cy') + num(el, 'r')));
  svg.querySelectorAll('text').forEach((el) => {
    const size = Number(el.getAttribute('font-size') ?? fontSize);
    const width = (el.textContent ?? '').length * size * GLYPH;
    const x = num(el, 'x');
    const anchor = el.getAttribute('text-anchor') ?? 'start';
    const x0 = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x;
    const y = num(el, 'y');
    check(`text "${el.textContent}"`, x0, y - size, x0 + width, y + size * 0.25);
  });
  return out;
}
