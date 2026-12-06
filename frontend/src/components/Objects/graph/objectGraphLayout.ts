import type { Core } from 'cytoscape';
import { runGraphLayout } from '../../../appbuilder/modules/graph/graphLayout';

const GAP = 18;

/** Moves overlapping cards apart along the axis where they overlap least, a few rounds; small graphs only. */
export const separateCards = (boxes: { id: string; x: number; y: number; w: number; h: number }[], rounds = 30) => {
  const out = boxes.map(b => ({ ...b }));
  for (let round = 0; round < rounds; round++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i], b = out[j];
        const dx = (a.w + b.w) / 2 + GAP - Math.abs(a.x - b.x);
        const dy = (a.h + b.h) / 2 + GAP - Math.abs(a.y - b.y);
        if (dx <= 0 || dy <= 0) continue;
        moved = true;
        if (dx < dy) {
          const push = (dx / 2) * (a.x <= b.x ? -1 : 1);
          a.x += push;
          b.x -= push;
        } else {
          const push = (dy / 2) * (a.y <= b.y ? -1 : 1);
          a.y += push;
          b.y -= push;
        }
      }
    }
    if (!moved) break;
  }
  return out;
};

/** The widget's cose layout with room for wide cards, then no two cards on top of each other. */
export const layOutCards = (instance: Core, layout: string) => {
  if (layout !== 'cose') {
    runGraphLayout(instance, layout);
    return;
  }
  runGraphLayout(instance, 'cose', { distance: 1.5, spread: 1.6 });
  if (instance.nodes().length > 150) return;
  const boxes = instance.nodes().map(n => ({ id: n.id(), x: n.position('x'), y: n.position('y'), w: n.width(), h: n.height() }));
  separateCards(boxes).forEach(b => instance.getElementById(b.id).position({ x: b.x, y: b.y }));
};
