import type { Core } from 'cytoscape';
import { runGraphLayout } from '../../../appbuilder/modules/graph/graphLayout';

const GAP = 18;

/** Moves overlapping cards apart along the axis where they overlap least, a few rounds; pinned cards stay put. */
export const separateCards = (boxes: { id: string; x: number; y: number; w: number; h: number }[], rounds = 30,
  pinned: Set<string> = new Set()) => {
  const out = boxes.map(b => ({ ...b }));
  for (let round = 0; round < rounds; round++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i], b = out[j];
        const fixedA = pinned.has(a.id), fixedB = pinned.has(b.id);
        if (fixedA && fixedB) continue;
        const dx = (a.w + b.w) / 2 + GAP - Math.abs(a.x - b.x);
        const dy = (a.h + b.h) / 2 + GAP - Math.abs(a.y - b.y);
        if (dx <= 0 || dy <= 0) continue;
        moved = true;
        const shareA = fixedA ? 0 : fixedB ? 1 : 0.5;
        const shareB = 1 - shareA;
        if (dx < dy) {
          const push = dx * (a.x <= b.x ? -1 : 1);
          a.x += push * shareA;
          b.x -= push * shareB;
        } else {
          const push = dy * (a.y <= b.y ? -1 : 1);
          a.y += push * shareA;
          b.y -= push * shareB;
        }
      }
    }
    if (!moved) break;
  }
  return out;
};

/**
 * The widget's cose layout with room for wide cards, then cards with a known position go back there and the others
 * move off them, so no two cards lie on top of each other.
 */
export const layOutCards = (instance: Core, layout: string, known: Record<string, { x: number; y: number }> = {}) => {
  runGraphLayout(instance, layout, layout === 'cose' ? { distance: 1.5, spread: 1.6 } : undefined);
  const pinned = new Set<string>();
  instance.nodes().forEach(n => {
    if (!known[n.id()]) return;
    n.position(known[n.id()]);
    pinned.add(n.id());
  });
  if ((layout !== 'cose' && pinned.size === 0) || instance.nodes().length > 150) return;
  const boxes = instance.nodes().map(n => ({ id: n.id(), x: n.position('x'), y: n.position('y'), w: n.width(), h: n.height() }));
  separateCards(boxes, 30, pinned).forEach(b => instance.getElementById(b.id).position({ x: b.x, y: b.y }));
};
