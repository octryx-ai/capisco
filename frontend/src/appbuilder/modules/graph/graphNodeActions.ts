/**
 * The node card's actions (nodeActions, a JSON list of buttons): open a page about the node, show only its
 * neighbourhood, hide it, copy a value. Free of React and cytoscape; a link entry is {label, icon?, link: {pageId,
 * params, constParams?, requiredParams?, openIn?}}.
 */
import type { GraphNode } from './graphModel';
import { internalPageLink } from '../../utils/pageLink';

export type NodeActionKind = 'link' | 'isolate' | 'hide' | 'copy';

export interface NodeAction {
  kind: NodeActionKind;
  label: string;
  icon?: string;
  link?: Record<string, any>;
  field?: string;
  groups?: string[];
  side?: 'source' | 'target';
}

const BUILT_IN: NodeActionKind[] = ['isolate', 'hide', 'copy'];

export const parseNodeActions = (raw: unknown): NodeAction[] => {
  let value: unknown = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) return [];
    try { value = JSON.parse(raw); } catch { return []; }
  }
  if (!Array.isArray(value)) return [];
  return value.slice(0, 12).flatMap((entry: any): NodeAction[] => {
    if (!entry || typeof entry !== 'object') return [];
    const groups = Array.isArray(entry.groups) ? entry.groups.map((g: unknown) => String(g).trim().toLowerCase()).filter(Boolean) : undefined;
    const side = entry.side === 'source' || entry.side === 'target' ? entry.side : undefined;
    const common = { label: typeof entry.label === 'string' ? entry.label : '', icon: typeof entry.icon === 'string' ? entry.icon : undefined,
      ...(groups && groups.length ? { groups } : {}), ...(side ? { side } : {}) };
    if (entry.link && typeof entry.link === 'object' && !Array.isArray(entry.link)) {
      return common.label ? [{ ...common, kind: 'link', link: entry.link }] : [];
    }
    const kind = String(entry.action || '') as NodeActionKind;
    if (!BUILT_IN.includes(kind)) return [];
    if (kind === 'copy' && (typeof entry.field !== 'string' || !entry.field.trim())) return [];
    return [{ ...common, kind, ...(kind === 'copy' ? { field: entry.field.trim() } : {}) }];
  });
};

/** The actions that apply to this node (its type and side), each link with its target address. */
export const actionsFor = (actions: NodeAction[], node: GraphNode): Array<NodeAction & { href?: string }> =>
  actions.flatMap(action => {
    if (action.groups && !action.groups.includes(String(node.group || '').trim().toLowerCase())) return [];
    if (action.side && node.side && action.side !== node.side) return [];
    if (action.kind === 'link') {
      const href = internalPageLink(action.link, node.data);
      return href ? [{ ...action, href }] : [];
    }
    if (action.kind === 'copy') {
      const value = node.data?.[action.field!];
      return value === null || value === undefined || String(value).trim() === '' ? [] : [action];
    }
    return [action];
  });

/** The node and its direct neighbours (isolate). */
export const neighbourhoodOf = (id: string, edges: Array<{ source: string; target: string }>): Set<string> => {
  const keep = new Set<string>([id]);
  edges.forEach(e => {
    if (e.source === id) keep.add(e.target);
    if (e.target === id) keep.add(e.source);
  });
  return keep;
};
