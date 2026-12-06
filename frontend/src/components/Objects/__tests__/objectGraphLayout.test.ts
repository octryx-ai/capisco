import { describe, it, expect } from 'vitest';
import { separateCards } from '../graph/objectGraphLayout';

describe('card layout', () => {
  it('pushes overlapping cards apart and leaves separate ones alone', () => {
    const [a, b, c] = separateCards([
      { id: 'a', x: 0, y: 0, w: 172, h: 44 }, { id: 'b', x: 40, y: 10, w: 172, h: 44 }, { id: 'c', x: 900, y: 900, w: 172, h: 44 }]);
    const apart = Math.abs(a.x - b.x) >= 172 + 18 - 0.01 || Math.abs(a.y - b.y) >= 44 + 18 - 0.01;
    expect(apart).toBe(true);
    expect(c).toMatchObject({ x: 900, y: 900 });
  });
});
