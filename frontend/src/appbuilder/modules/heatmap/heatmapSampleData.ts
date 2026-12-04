

const SAMPLE_DATA = (() => {
  const days = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const hours = ['00-06', '06-12', '12-18', '18-24'];
  const rows: any[] = [];
  let seed = 11;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  days.forEach((tag, ti) => {
    hours.forEach((h, hi) => {
      const basis = (ti >= 5 ? 1.6 : 1) * (hi === 2 ? 2.2 : hi === 1 ? 1.5 : 0.6);
      rows.push({ day: tag, time_window: h, amount: Math.round(basis * (200 + rnd() * 400)) });
    });
  });
  return rows;
})();

export { SAMPLE_DATA };
