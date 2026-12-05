/**
 * What breaks the canvas text roles (motion/text.ts) in a rendered drawing: text with no data-viz-text role on it or
 * around it, an svg role text with its own font-size attribute, and a value or label with no base size (--viz-font).
 */
export function textRoleProblems(container: HTMLElement): string[] {
  const problems: string[] = [];
  for (const el of Array.from(container.querySelectorAll('*'))) {
    const svgText = el.tagName.toLowerCase() === 'text';
    const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== '');
    if (!svgText && !own) continue;
    if (!(svgText ? (el.textContent ?? '').trim() : own)) continue;
    const roleEl = el.closest('[data-viz-text]') as HTMLElement | SVGElement | null;
    const text = (el.textContent ?? '').trim().slice(0, 24);
    if (!roleEl) {
      problems.push(`no role: "${text}"`);
      continue;
    }
    if (svgText && el.hasAttribute('font-size')) problems.push(`svg font-size attribute: "${text}"`);
    const role = roleEl.getAttribute('data-viz-text');
    if (role !== 'note' && !roleEl.style.getPropertyValue('--viz-font')) problems.push(`${role} without a base size: "${text}"`);
  }
  return problems;
}
