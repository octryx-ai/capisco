export interface DiffRow {
  type: 'unchanged' | 'added' | 'removed';
  line: number;
  text: string;
}

/** Line-by-line diff by position: a changed line shows as removed (old) plus added (new). */
export const computeLineDiff = (baseline: string, current: string): DiffRow[] => {
  const a = baseline.split('\n');
  const b = current.split('\n');
  const max = Math.max(a.length, b.length);
  const out: DiffRow[] = [];
  for (let i = 0; i < max; i++) {
    if (a[i] === b[i]) {
      if (a[i] !== undefined) out.push({ type: 'unchanged', line: i + 1, text: a[i] });
    } else {
      if (a[i] !== undefined) out.push({ type: 'removed', line: i + 1, text: a[i] });
      if (b[i] !== undefined) out.push({ type: 'added', line: i + 1, text: b[i] });
    }
  }
  return out;
};
