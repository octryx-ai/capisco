/**
 * Which option buttons fit on one line (overflow 'menu'): buttons are taken in order while they fit beside the "More"
 * menu, capped by maxVisible, and the selected option always stays visible. Pure; the component measures the widths in
 * an invisible row.
 */
export interface OverflowInput {
  /** Width of each button in px, in option order. */
  widths: number[];
  /** Width of the row. */
  available: number;
  gap: number;
  /** Width of the More button. */
  moreWidth: number;
  /** Index of the selected option, -1 for none. */
  selected: number;
  maxVisible?: number;
}

export interface OverflowResult { visible: number[]; hidden: number[] }

const total = (widths: number[], indices: number[], gap: number) =>
  indices.reduce((sum, i) => sum + widths[i], 0) + Math.max(0, indices.length - 1) * gap;

export function splitOverflow(m: OverflowInput): OverflowResult {
  const n = m.widths.length;
  const all = Array.from({ length: n }, (_, i) => i);
  const cap = m.maxVisible && m.maxVisible > 0 ? Math.floor(m.maxVisible) : n;
  if (n <= cap && total(m.widths, all, m.gap) <= m.available + 0.5) return { visible: all, hidden: [] };

  const room = m.available - m.moreWidth - m.gap;
  const visible: number[] = [];
  for (const i of all) {
    if (visible.length >= cap) break;
    if (total(m.widths, [...visible, i], m.gap) > room + 0.5) break;
    visible.push(i);
  }
  if (m.selected >= 0 && m.selected < n && !visible.includes(m.selected)) {
    // Make room for the selection: drop the last visible ones until it fits (and the cap holds)
    while (visible.length > 0 && (visible.length + 1 > cap || total(m.widths, [...visible, m.selected], m.gap) > room + 0.5)) visible.pop();
    visible.push(m.selected);
    visible.sort((a, b) => a - b);
  }
  return { visible, hidden: all.filter(i => !visible.includes(i)) };
}
