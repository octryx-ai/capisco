// Line-by-line comparison of two texts; each row carries the highlight class for its change.
export const simpleLineDiff = (a, b) => {
  const aL = (a || '').split('\n');
  const bL = (b || '').split('\n');
  const max = Math.max(aL.length, bL.length);
  const rows = [];
  for (let i = 0; i < max; i++) {
    const left = aL[i] ?? '';
    const right = bL[i] ?? '';
    let cls = '';
    if (left !== right) cls = left && !right ? 'bg-red-50' : (!left && right ? 'bg-green-50' : 'bg-yellow-50');
    rows.push({ left, right, cls });
  }
  return rows;
};
