/** Pure geometry of the graph layouts: parallel edge bends and the radial rings around a focus node. */

// ------------------------------------------------------------------ edges

/**
 * Bend of each edge for curved drawing: a single edge between two nodes gets a
 * gentle arc, parallel edges (evidence mode) fan out on alternating sides so
 * none hides another.
 */
export const edgeBends = (edges: { id: string; source: string; target: string }[], base = 18, step = 16): Map<string, number> => {
  const byPair = new Map<string, string[]>();
  edges.forEach(e => {
    const key = e.source < e.target ? `${e.source}\u0000${e.target}` : `${e.target}\u0000${e.source}`;
    const list = byPair.get(key) || [];
    list.push(e.id);
    byPair.set(key, list);
  });
  const out = new Map<string, number>();
  const direction = new Map(edges.map(e => [e.id, e.source < e.target ? 1 : -1] as const));
  byPair.forEach(ids =>
    ids.forEach((id, i) => {
      const side = i % 2 === 0 ? 1 : -1;
      out.set(id, side * (direction.get(id) || 1) * (base + step * Math.floor(i / 2)));
    })
  );
  return out;
};

// ------------------------------------------------------------------ radial layout

/**
 * Rings of a radial layout: the focus entity in the middle, its neighbours on the first ring, theirs on the
 * next. Without a focus the best connected node is the middle.
 */
export const radialRings = (
  ids: string[],
  edges: { source: string; target: string }[],
  roots: Iterable<string>,
  degree?: (id: string) => number
): Map<string, number> => {
  const adjacent = new Map<string, string[]>();
  ids.forEach(id => adjacent.set(id, []));
  edges.forEach(e => {
    if (!adjacent.has(e.source) || !adjacent.has(e.target)) return;
    adjacent.get(e.source)!.push(e.target);
    adjacent.get(e.target)!.push(e.source);
  });
  let start = Array.from(roots).filter(id => adjacent.has(id));
  if (start.length === 0 && ids.length) {
    const deg = degree || ((id: string) => adjacent.get(id)!.length);
    start = [ids.reduce((best, id) => (deg(id) > deg(best) ? id : best), ids[0])];
  }
  const depth = new Map<string, number>();
  const queue = [...start];
  start.forEach(id => depth.set(id, 0));
  while (queue.length) {
    const id = queue.shift()!;
    adjacent.get(id)!.forEach(n => {
      if (!depth.has(n)) {
        depth.set(n, depth.get(id)! + 1);
        queue.push(n);
      }
    });
  }
  const deepest = Math.max(0, ...Array.from(depth.values()));
  const out = new Map<string, number>();
  ids.forEach(id => out.set(id, deepest + 1 - (depth.has(id) ? depth.get(id)! : deepest + 1)));
  return out;
};

export interface RadialItem {
  id: string;
  ring: number;
  w: number;
  h: number;
  group?: string;
  label?: string;
}

/**
 * Positions of the radial layout. The rings are ELLIPSES shaped like the nodes: wide cards get a wide, flat
 * ellipse (they sit next to each other at the top and bottom and above each other at the sides), discs a
 * circle.
 */
export const radialPositions = (items: RadialItem[], edges: { source: string; target: string }[], spacing = 1): Map<string, { x: number; y: number }> => {
  const out = new Map<string, { x: number; y: number }>();
  if (items.length === 0) return out;
  const top = Math.max(...items.map(i => i.ring));
  const gap = 18 * spacing;
  const W = Math.max(...items.map(i => i.w)) + gap;
  const H = Math.max(...items.map(i => i.h)) + gap;
  const ratio = H / W;
  const neighbours = new Map<string, string[]>();
  edges.forEach(e => {
    (neighbours.get(e.source) || neighbours.set(e.source, []).get(e.source)!).push(e.target);
    (neighbours.get(e.target) || neighbours.set(e.target, []).get(e.target)!).push(e.source);
  });
  const angle = new Map<string, number>();
  // Boxes on an ellipse a x (a * ratio) need a >= W * n / (0.707 * 2 pi) not to overlap (see the derivation in the tests)
  const needed = (n: number) => (W * n) / (Math.SQRT1_2 * 2 * Math.PI);
  let a = 0;
  for (let ring = top; ring >= 0; ring--) {
    const members = items.filter(i => i.ring === ring);
    if (members.length === 0) continue;
    const depth = top - ring;
    if (depth === 0 && members.length === 1) {
      out.set(members[0].id, { x: 0, y: 0 });
      angle.set(members[0].id, -Math.PI / 2);
      continue;
    }
    // Where each node wants to be: the mean angle of its neighbours further in (first ring: none)
    const wish = (id: string): number | null => {
      const inner = (neighbours.get(id) || []).filter(n => angle.has(n));
      if (inner.length === 0 || depth <= 1) return null;
      const x = inner.reduce((s, n) => s + Math.cos(angle.get(n)!), 0);
      const y = inner.reduce((s, n) => s + Math.sin(angle.get(n)!), 0);
      return Math.atan2(y, x);
    };
    const sorted = members
      .map(m => ({ m, w: wish(m.id) }))
      .sort((p, q) =>
        p.w !== null && q.w !== null
          ? p.w - q.w
          : String(p.m.group || '').localeCompare(String(q.m.group || '')) || String(p.m.label || p.m.id).localeCompare(String(q.m.label || q.m.id))
      );
    // A crowded ring (16+) is staggered: every second node one box further out. Each half-ring then needs
    // only half the circumference, so the picture stays about a third smaller and the nodes readable.
    const stagger = members.length >= STAGGER_FROM && sorted.every(s => s.w === null);
    a = Math.max(a + W * (depth > 1 ? 1.2 : 1.05), needed(stagger ? Math.ceil(members.length / 2) : members.length), depth === 0 ? 0 : W * 1.1);
    const step = (2 * Math.PI) / members.length;
    const minStep = Math.min(step, (Math.SQRT1_2 * W) / a > 0 ? W / (Math.SQRT1_2 * a) : step);
    let angles: number[];
    if (sorted.every(s => s.w === null)) {
      angles = sorted.map((_, i) => -Math.PI / 2 + i * step);
    } else {
      // Wished angles, pushed apart to the minimum step
      angles = sorted.map(s => s.w ?? -Math.PI / 2);
      for (let i = 1; i < angles.length; i++) if (angles[i] - angles[i - 1] < minStep) angles[i] = angles[i - 1] + minStep;
    }
    sorted.forEach((s, i) => {
      const t = angles[i];
      const r = stagger && i % 2 === 1 ? a + W : a;
      angle.set(s.m.id, t);
      out.set(s.m.id, { x: Math.round(r * Math.cos(t)), y: Math.round(r * ratio * Math.sin(t)) });
    });
    if (stagger) a += W;
  }
  return out;
};

/** From this many nodes on one ring the radial layout staggers it (two half-rings). */
export const STAGGER_FROM = 16;
