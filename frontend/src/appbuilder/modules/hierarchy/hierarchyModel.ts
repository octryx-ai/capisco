import { toNumber } from '../../viz/format';

/**
 * A 2-4 level hierarchy (country -> store -> product) from flat rows, shared by sunburst and partition: rows of the
 * same path are summed and values <= 0 or unreadable are skipped and counted. A node keeps at most MAX_CHILDREN
 * children; the rest becomes one non-drillable "Other" node per parent.
 */
export const MAX_CHILDREN = 24;
export const OTHER_ID = '\u0000other';

export interface HNode {
  /** unique path key */
  id: string;
  name: string;
  depth: number;
  value: number;
  children: HNode[];
  parent: HNode | null;
  /** raw level values from the root down to this node (point.x and groups of a drill) */
  raw: unknown[];
  /** index of the top-level ancestor (colour) */
  top: string;
  other?: boolean;
}

export interface Tree {
  root: HNode;
  levels: string[];
  skipped: number;
  depth: number;
}

const nameOf = (v: unknown): string => (v === null || v === undefined || String(v).trim() === '' ? '–' : String(v));

export const buildTree = (rows: any[], levels: string[], valueField: string, otherLabel = 'Other'): Tree => {
  const root: HNode = { id: '', name: '', depth: 0, value: 0, children: [], parent: null, raw: [], top: '' };
  const index = new Map<string, HNode>();
  let skipped = 0;
  if (levels.length === 0) return { root, levels, skipped, depth: 0 };
  rows.forEach(r => {
    // count of rows when no value column is configured
    const v = valueField ? toNumber(r?.[valueField]) : 1;
    if (v === null || v <= 0) {
      skipped++;
      return;
    }
    let parent = root;
    levels.forEach((level, i) => {
      const raw = r?.[level];
      const id = `${parent.id}\u0001${nameOf(raw)}`;
      let node = index.get(id);
      if (!node) {
        node = { id, name: nameOf(raw), depth: i + 1, value: 0, children: [], parent, raw: [...parent.raw, raw], top: i === 0 ? nameOf(raw) : parent.top };
        index.set(id, node);
        parent.children.push(node);
      }
      node.value += v;
      parent = node;
    });
    root.value += v;
  });
  const finish = (node: HNode) => {
    node.children.sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
    if (node.children.length > MAX_CHILDREN) {
      const rest = node.children.slice(MAX_CHILDREN - 1);
      const other: HNode = {
        id: `${node.id}\u0001${OTHER_ID}`,
        name: `${otherLabel} (${rest.length})`,
        depth: node.depth + 1,
        value: rest.reduce((s, c) => s + c.value, 0),
        children: [],
        parent: node,
        raw: [...node.raw, null],
        top: node.depth === 0 ? OTHER_ID : node.top,
        other: true
      };
      node.children = [...node.children.slice(0, MAX_CHILDREN - 1), other];
    }
    node.children.forEach(finish);
  };
  finish(root);
  return { root, levels, skipped, depth: levels.length };
};

/** The node of a path key, or the root. */
export const findNode = (root: HNode, id: string): HNode => {
  if (!id) return root;
  const walk = (n: HNode): HNode | null => {
    if (n.id === id) return n;
    if (!id.startsWith(n.id)) return null;
    for (const c of n.children) {
      const hit = walk(c);
      if (hit) return hit;
    }
    return null;
  };
  return walk(root) || root;
};

/** Root ... node (for the breadcrumb). */
export const ancestry = (node: HNode): HNode[] => {
  const out: HNode[] = [];
  for (let n: HNode | null = node; n; n = n.parent) out.unshift(n);
  return out;
};

export interface Slice {
  node: HNode;
  /** 0..1 start/end within the focused node */
  a0: number;
  a1: number;
  /** ring / column relative to the focus (1 = first level below it) */
  level: number;
}

/** Partition layout below a focus node: every descendant as a share of the focus value. */
export const partition = (focus: HNode, maxLevels = 4): Slice[] => {
  const out: Slice[] = [];
  const walk = (node: HNode, a0: number, span: number, level: number) => {
    if (level > maxLevels || node.value <= 0) return;
    let at = a0;
    node.children.forEach(child => {
      const w = (child.value / node.value) * span;
      out.push({ node: child, a0: at, a1: at + w, level });
      walk(child, at, w, level + 1);
      at += w;
    });
  };
  walk(focus, 0, 1, 1);
  return out;
};

/** Depth of the subtree below a node (0 = leaf). */
export const heightOf = (node: HNode): number => (node.children.length === 0 ? 0 : 1 + Math.max(...node.children.map(heightOf)));

/** The drill point of a node: x = level 1 raw value, groups = deeper levels by column name. */
export const pointOf = (node: HNode, levels: string[]): { x: unknown; groups: Record<string, string> } => {
  const groups: Record<string, string> = {};
  node.raw.slice(1).forEach((v, i) => {
    groups[levels[i + 1]] = v === null || v === undefined ? '' : String(v);
  });
  return { x: node.raw[0], groups };
};

/** Leaves as flat rows for the table twin and the export. */
export const leafRows = (root: HNode, levels: string[]): Record<string, unknown>[] => {
  const out: Record<string, unknown>[] = [];
  const walk = (n: HNode) => {
    if (n.children.length === 0 && n !== root) {
      const row: Record<string, unknown> = {};
      levels.forEach((l, i) => {
        row[l] = i < n.raw.length ? (n.other && i === n.raw.length - 1 ? n.name : n.raw[i]) : '';
      });
      row.__value = n.value;
      out.push(row);
    }
    n.children.forEach(walk);
  };
  walk(root);
  return out;
};
