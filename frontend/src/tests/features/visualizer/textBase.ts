/** A text's base size at fit 1: its role's --viz-font (motion/text.ts), else its font-size attribute. */
export function baseFont(el: Element): number {
  const role = (el as SVGElement | HTMLElement).style?.getPropertyValue('--viz-font');
  return parseFloat(role || el.getAttribute('font-size') || '0');
}
