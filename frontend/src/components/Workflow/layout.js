/**
 * Arranges a workflow's nodes, e.g. after the API left overlapping positions.
 * Levels are derived from the EDGES: every node sits one level below its predecessor, siblings side by side.
 */

/**
 * Spacing BETWEEN the nodes; the node sizes themselves are measured, not estimated.
 * A loop or script node is several times taller than a response node, so a fixed row spacing made them overlap.
 */
const GAP_X = 60;
const GAP_Y = 70;
const MARGIN_X = 80;
const MARGIN_Y = 40;
/** Only when nothing has been measured yet (a freshly inserted node). */
const FALLBACK_WIDTH = 280;
const FALLBACK_HEIGHT = 160;

/**
 * @param {Array} nodes nodes with { id }
 * @param {Array} edges edges with { source, target }
 * @returns {Array} the same nodes with a new position
 */
export function arrange(nodes, edges) {
  if (!Array.isArray(nodes) || nodes.length === 0) return nodes;
  const edgeList = Array.isArray(edges) ? edges : [];

  const incoming = new Map();
  const outgoing = new Map();
  nodes.forEach((n) => {
    incoming.set(n.id, []);
    outgoing.set(n.id, []);
  });
  edgeList.forEach((e) => {
    if (!incoming.has(e.target) || !outgoing.has(e.source)) return;
    incoming.get(e.target).push(e.source);
    outgoing.get(e.source).push(e.target);
  });

  // Starting points: nodes without a predecessor. If there are none (a pure
  // cycle), the first node serves as the entry - otherwise the diagram would
  // be left untouched.
  let start = nodes.filter((n) => incoming.get(n.id).length === 0).map((n) => n.id);
  if (start.length === 0) start = [nodes[0].id];

  const level = new Map();
  start.forEach((id) => level.set(id, 0));
  const queue = [...start];
  // An upper bound against cycles: every node may sink only so many times.
  let steps = 0;
  const limit = nodes.length * edgeList.length + nodes.length + 10;
  while (queue.length > 0 && steps < limit) {
    steps++;
    const id = queue.shift();
    const own = level.get(id) ?? 0;
    (outgoing.get(id) || []).forEach((target) => {
      const previous = level.get(target);
      if (previous === undefined || previous < own + 1) {
        level.set(target, own + 1);
        queue.push(target);
      }
    });
  }
  // Unreachable nodes go below the rest instead of landing at (0,0).
  const deepest = Math.max(0, ...Array.from(level.values()));
  nodes.forEach((n) => {
    if (!level.has(n.id)) level.set(n.id, deepest + 1);
  });

  const perLevel = new Map();
  nodes.forEach((n) => {
    const e = level.get(n.id);
    if (!perLevel.has(e)) perLevel.set(e, []);
    perLevel.get(e).push(n.id);
  });

  // Measured sizes: React Flow fills in width/height (newer: measured) after drawing.
  // Before the first draw the fallback applies.
  const size = new Map();
  nodes.forEach((n) => {
    size.set(n.id, {
      b: n.measured?.width ?? n.width ?? FALLBACK_WIDTH,
      h: n.measured?.height ?? n.height ?? FALLBACK_HEIGHT
    });
  });

  const positions = new Map();
  let y = MARGIN_Y;
  Array.from(perLevel.keys()).sort((a, b) => a - b).forEach((e) => {
    const row = perLevel.get(e);
    const widths = row.map((id) => size.get(id).b);
    const total = widths.reduce((s, b) => s + b, 0) + GAP_X * (row.length - 1);
    // Centre them, so that a straight workflow forms a straight line.
    let x = MARGIN_X - total / 2;
    row.forEach((id, i) => {
      positions.set(id, { x: Math.round(x), y: Math.round(y) });
      x += widths[i] + GAP_X;
    });
    // The next level starts below the TALLEST node of this level.
    y += Math.max(...row.map((id) => size.get(id).h)) + GAP_Y;
  });

  // Shift everything right, so that no negative values arise.
  const smallestX = Math.min(...Array.from(positions.values()).map((p) => p.x));
  const shift = smallestX < MARGIN_X ? MARGIN_X - smallestX : 0;

  return nodes.map((n) => {
    const p = positions.get(n.id);
    return p ? { ...n, position: { x: p.x + shift, y: p.y } } : n;
  });
}

export default arrange;
