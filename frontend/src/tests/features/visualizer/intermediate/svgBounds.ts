/** Shared by the W4 renderer tests: every drawn primitive must sit inside the svg's viewBox. */
const GLYPH = 0.62; // average glyph width / font size, generous for the mono face

/** Sum of the translate() transforms of the groups around an element (the renderers use nothing else). */
function offset(svg: Element, el: Element): [number, number] {
  let dx = 0;
  let dy = 0;
  for (let p = el.parentElement; p && p !== svg; p = p.parentElement) {
    const m = /translate\(\s*(-?[\d.]+)[ ,]+(-?[\d.]+)\s*\)/.exec(p.getAttribute('transform') ?? '');
    if (m) {
      dx += Number(m[1]);
      dy += Number(m[2]);
    }
  }
  return [dx, dy];
}

export function svgBoundsViolations(svg: Element, defaultFont = 13): string[] {
  const [, , W, H] = (svg.getAttribute('viewBox') ?? '').split(' ').map(Number);
  const out: string[] = [];
  const num = (el: Element, a: string): number => Number(el.getAttribute(a) ?? 0);
  const check = (what: string, el: Element, x0: number, y0: number, x1: number, y1: number) => {
    const [dx, dy] = offset(svg, el);
    if (x0 + dx < -0.5 || y0 + dy < -0.5 || x1 + dx > W + 0.5 || y1 + dy > H + 0.5) {
      out.push(`${what}: [${x0 + dx}, ${y0 + dy}] - [${x1 + dx}, ${y1 + dy}] outside ${W}x${H}`);
    }
  };
  svg.querySelectorAll('rect').forEach((el) =>
    check('rect', el, num(el, 'x'), num(el, 'y'), num(el, 'x') + num(el, 'width'), num(el, 'y') + num(el, 'height')));
  svg.querySelectorAll('line').forEach((el) =>
    check('line', el, Math.min(num(el, 'x1'), num(el, 'x2')), Math.min(num(el, 'y1'), num(el, 'y2')), Math.max(num(el, 'x1'), num(el, 'x2')), Math.max(num(el, 'y1'), num(el, 'y2'))));
  svg.querySelectorAll('circle').forEach((el) =>
    check('circle', el, num(el, 'cx') - num(el, 'r'), num(el, 'cy') - num(el, 'r'), num(el, 'cx') + num(el, 'r'), num(el, 'cy') + num(el, 'r')));
  svg.querySelectorAll('text').forEach((el) => {
    // The base size: a text role's --viz-font (motion/text.ts) on the text or around it, else an inherited font-size attribute.
    const role = el.closest('[style*="--viz-font"]') as SVGElement | null;
    const size = parseFloat(role?.style.getPropertyValue('--viz-font') ?? '') || Number(el.closest('[font-size]')?.getAttribute('font-size') ?? defaultFont);
    const width = (el.textContent ?? '').length * size * GLYPH;
    const x = num(el, 'x');
    const anchor = el.getAttribute('text-anchor') ?? 'start';
    const x0 = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x;
    const y = num(el, 'y');
    // An alphabetic baseline: an ascent of about one size above y; a central one: half a size each way.
    const central = el.getAttribute('dominant-baseline') === 'central';
    check(`text "${el.textContent}"`, el, x0, central ? y - size / 2 : y - size, x0 + width, central ? y + size / 2 : y + size * 0.25);
  });
  return out;
}
