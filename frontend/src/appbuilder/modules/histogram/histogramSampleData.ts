

const SAMPLE_DATA = (() => {
  const rows: any[] = [];
  let seed = 23;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 600; i += 1) {
    // a right-skewed distribution, as amount fields typically have
    const basis = Math.pow(rnd(), 2.4);
    rows.push({
      amount: Math.round(10 + basis * 2400),
      channel: rnd() < 0.55 ? 'Web' : rnd() < 0.7 ? 'App' : 'Branch'
    });
  }
  return rows;
})();

export { SAMPLE_DATA };
