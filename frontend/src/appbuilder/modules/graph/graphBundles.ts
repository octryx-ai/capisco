import type { GraphData, GraphEdge, GraphNode } from './graphModel';

/**
 * Bundling many look-alike leaves (bundleTypes): nodes of a listed type that hang on exactly the same
 * neighbours - the twenty other accounts that used one IP network - collapse into ONE node "+20 other
 * accounts" with the summed edges to those neighbours. A click opens the bundle again (its members are laid
 * around it, nothing else moves).
 */

export const BUNDLE_PREFIX = 'bundle:';
export const DEFAULT_BUNDLE_MIN = 3;

export interface GraphBundle {
  id: string;
  type: string;
  members: GraphNode[];
  neighbours: string[];
}

export interface BundleConfig {
  types: readonly string[];
  /** Smallest group that becomes a bundle (>= 2). */
  min?: number;
  /** Ids that stay single (focus node). */
  keep?: ReadonlySet<string>;
  /** Bundle ids the viewer opened. */
  open?: ReadonlySet<string>;
  /** Caption of a bundle, e.g. "+12 other accounts". */
  label?: (type: string, count: number) => string;
}

export interface BundleResult {
  graph: GraphData;
  bundles: Map<string, GraphBundle>;
}

/** bundleTypes as written in the properties: a JSON array or a comma list. */
export const parseBundleTypes = (raw: unknown): string[] => {
  if (Array.isArray(raw))
    return raw
      .map(String)
      .map(s => s.trim())
      .filter(Boolean);
  const text = String(raw ?? '').trim();
  if (!text) return [];
  if (text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text);
      return Array.isArray(parsed)
        ? parsed
            .map(String)
            .map(s => s.trim())
            .filter(Boolean)
        : [];
    } catch {
      return [];
    }
  }
  return text
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
};

/**
 * bundleLabel: the caption of a bundle in the page's own words, with {{count}} (and {{type}}), e.g.
 * "+{{count}} other accounts" or a t:key - one text for every bundled type, or a JSON object per type
 * ({"Other account": "t:page.otherAccounts", "Partner": "..."}, keys case-insensitive). Empty -> the default caption.
 */
export interface BundleLabels {
  all?: string;
  byType: Record<string, string>;
}
export const parseBundleLabel = (raw: unknown): BundleLabels => {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return { byType: {} };
  if (text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const byType: Record<string, string> = {};
        Object.entries(parsed).forEach(([k, v]) => {
          if (typeof v === 'string' && v.trim()) byType[k.trim().toLowerCase()] = v.trim();
        });
        return { byType };
      }
    } catch {
      /* not JSON: one text for every type */
    }
  }
  return { all: text, byType: {} };
};
export const bundleLabelFor = (labels: BundleLabels, type: string | undefined): string | undefined =>
  labels.byType[String(type ?? '').toLowerCase()] ?? labels.all;
/** Fills {{count}} and {{type}} of a caption that was not already filled by the translation. */
export const fillBundleLabel = (text: string, count: number, type: string): string =>
  text.replace(/\{\{\s*count\s*\}\}/g, String(count)).replace(/\{\{\s*type\s*\}\}/g, type);

const hash = (text: string): string => {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};

export const isBundleId = (id: string): boolean => id.startsWith(BUNDLE_PREFIX);

export function bundleGraph(graph: GraphData, config: BundleConfig): BundleResult {
  const types = new Set(config.types.map(t => t.toLowerCase()));
  const min = Math.max(2, Math.floor(Number(config.min) || DEFAULT_BUNDLE_MIN));
  const empty = { graph, bundles: new Map<string, GraphBundle>() };
  if (types.size === 0 || graph.nodes.length === 0) return empty;
  const keep = config.keep ?? new Set<string>();
  const open = config.open ?? new Set<string>();

  const neighbours = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (!neighbours.has(a)) neighbours.set(a, new Set());
    neighbours.get(a)!.add(b);
  };
  graph.edges.forEach(e => {
    if (e.source !== e.target) {
      link(e.source, e.target);
      link(e.target, e.source);
    }
  });

  const candidate = (n: GraphNode) => !!n.group && types.has(n.group.toLowerCase()) && !keep.has(n.id) && (neighbours.get(n.id)?.size ?? 0) > 0;
  const candidates = new Set(graph.nodes.filter(candidate).map(n => n.id));
  const groups = new Map<string, GraphNode[]>();
  graph.nodes.forEach(n => {
    if (!candidates.has(n.id)) return;
    const around = [...(neighbours.get(n.id) || [])];
    if (around.some(id => candidates.has(id))) return;
    const signature = `${n.group!.toLowerCase()}|${around.sort().join('\u0001')}`;
    if (!groups.has(signature)) groups.set(signature, []);
    groups.get(signature)!.push(n);
  });

  const bundles = new Map<string, GraphBundle>();
  const memberOf = new Map<string, string>();
  groups.forEach((members, signature) => {
    if (members.length < min) return;
    const type = members[0].group!;
    const id = `${BUNDLE_PREFIX}${type}:${hash(signature)}`;
    if (open.has(id)) return;
    const around = [...(neighbours.get(members[0].id) || [])].sort();
    bundles.set(id, { id, type, members, neighbours: around });
    members.forEach(m => memberOf.set(m.id, id));
  });
  if (bundles.size === 0) return empty;

  // Edges: those of the members merge per (bundle, neighbour, direction)
  const merged = new Map<string, GraphEdge & { count: number }>();
  const edges: GraphEdge[] = [];
  graph.edges.forEach(e => {
    const sourceBundle = memberOf.get(e.source);
    const targetBundle = memberOf.get(e.target);
    if (!sourceBundle && !targetBundle) {
      edges.push(e);
      return;
    }
    const source = sourceBundle || e.source;
    const target = targetBundle || e.target;
    const key = `${source}\u0001${target}`;
    const known = merged.get(key);
    if (!known) {
      const first: GraphEdge & { count: number } = {
        ...e,
        id: `${BUNDLE_PREFIX}edge:${hash(key)}`,
        source,
        target,
        count: 1,
        weight: e.weight ?? 1,
        colorValues: [...(e.colorValues || [])],
        data: { ...e.data, bundledEdges: 1 }
      };
      merged.set(key, first);
      edges.push(first);
      return;
    }
    known.count += 1;
    known.weight = (known.weight ?? 1) + (e.weight ?? 1);
    (e.colorValues || []).forEach(v => {
      if (!known.colorValues!.includes(v)) known.colorValues!.push(v);
    });
    if (e.labelSum !== undefined) known.labelSum = (known.labelSum ?? 0) + e.labelSum;
    if (known.label !== e.label) known.label = undefined;
    known.data = { ...known.data, bundledEdges: known.count };
  });

  const nodes: GraphNode[] = [];
  const placed = new Set<string>();
  graph.nodes.forEach(n => {
    const bundleId = memberOf.get(n.id);
    if (!bundleId) {
      nodes.push(n);
      return;
    }
    if (placed.has(bundleId)) return;
    placed.add(bundleId);
    const bundle = bundles.get(bundleId)!;
    const count = bundle.members.length;
    // The bundle shows what its members show: the first icon / badge, and a highlight when any member has one
    const attrs: Record<string, string> = {};
    bundle.members.forEach(m =>
      Object.entries(m.attrs || {}).forEach(([k, v]) => {
        if (v && !attrs[k]) attrs[k] = v;
      })
    );
    nodes.push({
      id: bundleId,
      label: config.label ? config.label(bundle.type, count) : `+${count} ${bundle.type}`,
      group: bundle.type,
      degree: 0,
      side: n.side,
      attrs,
      data: {
        bundle: true,
        bundleCount: count,
        bundleType: bundle.type,
        members: bundle.members.map(m => m.id),
        memberLabels: bundle.members.map(m => m.label)
      },
      bundle: { count, members: bundle.members.map(m => m.id), labels: bundle.members.map(m => m.label) }
    });
  });
  const degree = new Map<string, number>();
  edges.forEach(e => {
    degree.set(e.source, (degree.get(e.source) ?? 0) + 1);
    degree.set(e.target, (degree.get(e.target) ?? 0) + 1);
  });
  const withDegree = nodes.map(n => ((degree.get(n.id) ?? 0) === n.degree ? n : { ...n, degree: degree.get(n.id) ?? 0 }));
  return { graph: { ...graph, nodes: withDegree, edges: edges.map(({ count, ...e }: any) => e as GraphEdge) }, bundles };
}
