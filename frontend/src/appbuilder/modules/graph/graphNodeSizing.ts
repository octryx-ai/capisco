import type { GraphNode } from './graphModel';
import { nodeSize } from './graphModel';

/** How a size value maps to a diameter: sqrt keeps the area proportional, log tames long tails. */
export type NodeSizeScale = 'sqrt' | 'linear' | 'log';

export const nodeSizeScale = (raw: unknown): NodeSizeScale => (raw === 'linear' || raw === 'log' ? raw : 'sqrt');

const sizeValue = (node: GraphNode): number | null => {
  const raw = node.attrs?.size;
  if (raw === undefined || String(raw).trim() === '') return null;
  const n = Number(String(raw).trim());
  return Number.isFinite(n) ? n : null;
};

/** The share 0..1 of a value between the smallest and the largest one on the chosen scale. */
export const scaledShare = (value: number, min: number, max: number, scale: NodeSizeScale): number => {
  if (max <= min) return 1;
  const v = Math.min(max, Math.max(min, value));
  if (scale === 'linear') return (v - min) / (max - min);
  if (scale === 'log') return Math.log1p(v - min) / Math.log1p(max - min);
  return Math.sqrt((v - min) / (max - min));
};

/** Diameters of a graph sized by a value: wider than the degree range so icon nodes (at least 34 px) still differ. */
const SIZED_MIN = 24;
const SIZED_MAX = 72;

/**
 * The base diameter of every node: from its size value (sizeField) when the graph has any, else from its degree.
 * Nodes without a size value in a sized graph get the smallest diameter.
 */
export const nodeBaseSizes = (nodes: GraphNode[], scale: NodeSizeScale, min = 18, max = 46): Map<string, number> => {
  const values = new Map<string, number>();
  nodes.forEach(n => {
    const v = sizeValue(n);
    if (v !== null) values.set(n.id, v);
  });
  const out = new Map<string, number>();
  if (values.size === 0) {
    const maxDegree = nodes.reduce((m, n) => Math.max(m, n.degree), 0);
    nodes.forEach(n => out.set(n.id, nodeSize(n.degree, maxDegree, min, max)));
    return out;
  }
  const all = Array.from(values.values());
  const low = Math.min(0, ...all);
  const high = Math.max(...all);
  nodes.forEach(n => {
    const v = values.get(n.id);
    out.set(n.id, v === undefined ? SIZED_MIN : Math.round(SIZED_MIN + scaledShare(v, low, high, scale) * (SIZED_MAX - SIZED_MIN)));
  });
  return out;
};
