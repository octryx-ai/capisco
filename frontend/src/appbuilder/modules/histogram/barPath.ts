

/** Bar with rounded top corners (at the bottom it sits on the axis). */
const barPath = (x: number, y: number, w: number, h: number, r: number): string => {
  const rr = Math.max(0, Math.min(r, w / 2, h));
  return [
    'M', x, ',', y + h,
    'L', x, ',', y + rr,
    'Q', x, ',', y, ' ', x + rr, ',', y,
    'L', x + w - rr, ',', y,
    'Q', x + w, ',', y, ' ', x + w, ',', y + rr,
    'L', x + w, ',', y + h,
    'Z'
  ].join('');
};

export { barPath };
