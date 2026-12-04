/** Sample data in the editor: two groups with a visible correlation. */
export const SAMPLE_DATA = (() => {
  const rows: any[] = [];
  let seed = 7;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 90; i += 1) {
    const group = i % 3 === 0 ? 'Online' : 'In store';
    const amount = 50 + rnd() * 950;
    const basis = group === 'Online' ? 0.9 : 0.35;
    rows.push({
      amount: Math.round(amount),
      value: Math.round(Math.min(100, Math.max(0, amount * basis * 0.1 + rnd() * 25))),
      group,
      count: Math.round(1 + rnd() * 20)
    });
  }
  return rows;
})();
