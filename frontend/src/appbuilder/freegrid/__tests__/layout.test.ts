import { firstOverlap, growItem, moveItem, nudgeItem, placeNew, resizeItem } from '../layout';
import type { GridItem } from '../model';

const cell = (id: string, x: number, y: number, w: number, h: number): GridItem => ({ id, x, y, w, h });
const at = (items: GridItem[], id: string) => { const i = items.find(c => c.id === id)!; return [i.x, i.y, i.w, i.h]; };
const free = { columns: 24, fillUp: false, minRows: 4 };
const fill = { columns: 24, fillUp: true, minRows: 4 };

/** Four key figures in a row and a chart below - a typical dashboard section. */
const board = () => [cell('a', 0, 0, 6, 12), cell('b', 6, 0, 6, 12), cell('c', 12, 0, 6, 12), cell('d', 18, 0, 6, 12), cell('chart', 0, 12, 24, 30)];

describe('no overlaps, whatever is dragged or resized', () => {
  // deterministic pseudo-random sequence, so a failure can be replayed
  let seed = 7;
  const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (const options of [free, fill]) {
    test(`${options.fillUp ? 'fill up' : 'free'}: 400 random moves and resizes keep every tile inside the columns and apart`, () => {
      let items: GridItem[] = Array.from({ length: 9 }, (_, i) => cell(`t${i}`, (i % 4) * 6, Math.floor(i / 4) * 12, 6, 12));
      for (let step = 0; step < 400; step++) {
        const id = `t${rnd(9)}`;
        items = rnd(2) === 0
          ? moveItem(items, id, rnd(30) - 3, rnd(60) - 3, options)
          : resizeItem(items, id, rnd(26), rnd(40), options);
        expect(firstOverlap(items)).toBeNull();
        for (const i of items) {
          expect(i.x).toBeGreaterThanOrEqual(0);
          expect(i.x + i.w).toBeLessThanOrEqual(24);
          expect(i.y).toBeGreaterThanOrEqual(0);
          expect(i.h).toBeGreaterThanOrEqual(4);
        }
      }
    });
  }
});

describe('drag', () => {
  test('a tile dropped onto another pushes it (and what is below) down; the dropped tile lands exactly where it was put', () => {
    const next = moveItem(board(), 'chart', 0, 0, free);
    expect(at(next, 'chart')).toEqual([0, 0, 24, 30]);
    expect(at(next, 'a')).toEqual([0, 30, 6, 12]);
    expect(at(next, 'd')).toEqual([18, 30, 6, 12]);
  });
  test('free: tiles stay where they were put, gaps stay', () => {
    const next = moveItem(board(), 'b', 6, 50, free);
    expect(at(next, 'b')).toEqual([6, 50, 6, 12]);
    expect(at(next, 'chart')).toEqual([0, 12, 24, 30]);
  });
  test('fill up: a tile dragged past a neighbour\'s top swaps with it, nothing leaves a gap', () => {
    const next = moveItem(board(), 'a', 0, 13, fill);
    expect(at(next, 'chart')).toEqual([0, 12, 24, 30]);
    expect(at(next, 'a')).toEqual([0, 42, 6, 12]);
    const back = moveItem(next, 'a', 0, 0, fill);
    expect(at(back, 'a')).toEqual([0, 0, 6, 12]);
    expect(at(back, 'chart')).toEqual([0, 12, 24, 30]);
  });
  test('a tile is never wider than the columns or placed outside them', () => {
    const next = moveItem(board(), 'a', 30, -5, free);
    expect(at(next, 'a')).toEqual([18, 0, 6, 12]);
  });
});

describe('resize at the corner', () => {
  test('growing pushes the neighbours below down instead of covering them', () => {
    const next = resizeItem(board(), 'a', 6, 20, free);
    expect(at(next, 'a')).toEqual([0, 0, 6, 20]);
    expect(at(next, 'chart')).toEqual([0, 20, 24, 30]);
  });
  test('growing sideways into a neighbour moves the neighbour down', () => {
    const next = resizeItem(board(), 'a', 9, 12, free);
    expect(at(next, 'a')).toEqual([0, 0, 9, 12]);
    expect(at(next, 'b')[1]).toBe(12);
  });
  test('never narrower than one column, lower than the minimum or wider than the rest of the row', () => {
    expect(at(resizeItem(board(), 'a', 0, 1, free), 'a')).toEqual([0, 0, 1, 4]);
    expect(at(resizeItem(board(), 'd', 40, 12, free), 'd')).toEqual([18, 0, 6, 12]);
  });
});

describe('keyboard', () => {
  test('arrows move a column left/right; with Shift the tile grows/shrinks', () => {
    const right = nudgeItem(board(), 'chart', 'ArrowRight', 2, free);
    expect(at(right, 'chart')).toEqual([0, 12, 24, 30]); // full width cannot move sideways
    const moved = nudgeItem(board(), 'd', 'ArrowLeft', 2, free);
    expect(at(moved, 'd')).toEqual([17, 0, 6, 12]);
    expect(at(moved, 'c')[1]).toBe(12); // it would cover "c": "c" makes room
    const wider = growItem(board(), 'chart', 'ArrowLeft', 2, free);
    expect(at(wider, 'chart')).toEqual([0, 12, 23, 30]);
    const higher = growItem(board(), 'a', 'ArrowDown', 2, free);
    expect(at(higher, 'a')).toEqual([0, 0, 6, 14]);
    expect(at(higher, 'chart')).toEqual([0, 14, 24, 30]);
  });
  test('free: up/down move by a step; fill up: past the next tile above or below', () => {
    expect(at(nudgeItem(board(), 'chart', 'ArrowDown', 2, free), 'chart')).toEqual([0, 14, 24, 30]);
    const down = nudgeItem(board(), 'a', 'ArrowDown', 2, fill);
    expect(at(down, 'chart')).toEqual([0, 12, 24, 30]);
    expect(at(down, 'a')).toEqual([0, 42, 6, 12]);
    const up = nudgeItem(down, 'a', 'ArrowUp', 2, fill);
    expect(at(up, 'a')).toEqual([0, 0, 6, 12]);
    expect(nudgeItem(board(), 'a', 'ArrowUp', 2, fill)).toEqual(board());
  });
});

describe('a new tile', () => {
  test('beside the tile it follows when the row has room, else right below it', () => {
    const row = [cell('a', 0, 0, 6, 12), cell('chart', 0, 12, 24, 30)];
    expect(at(placeNew(row, { id: 'n', w: 6, h: 12 }, 'a', fill), 'n')).toEqual([6, 0, 6, 12]);
    const full = placeNew(board(), { id: 'n', w: 6, h: 12 }, 'b', fill);
    expect(at(full, 'n')).toEqual([6, 12, 6, 12]);
    expect(at(full, 'chart')).toEqual([0, 24, 24, 30]);
    expect(firstOverlap(full)).toBeNull();
  });
  test('without an anchor: right of the last row if it fits, else a new row at the bottom', () => {
    expect(at(placeNew([cell('a', 0, 0, 6, 12)], { id: 'n', w: 12, h: 30 }, undefined, fill), 'n')).toEqual([6, 0, 12, 30]);
    expect(at(placeNew(board(), { id: 'n', w: 12, h: 30 }, undefined, fill), 'n')).toEqual([0, 42, 12, 30]);
  });
});
