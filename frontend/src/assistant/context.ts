/** Context adapters return references, never raw store snapshots or loaded data. Modules may register their own adapter. */
import { useEffect, useRef } from 'react';
import { getAppBuilderStore } from '../appbuilder/store/storeRegistry';
export type DataRule = {
  dataset: string;
  datasetId?: number;
  keyColumns: string[];
  fields: string[];
  dataAsOf: string;
  allowedModels?: string[];
  sourceMode?: string;
  allFields?: boolean;
};
export type AssistantContext = {
  pageId: number | null;
  draft: boolean;
  filters: Record<string, string>;
  selections: { dataset: string; keys: Record<string, string | number>; componentId?: string }[];
};
export type ContextAdapter = (pathname: string, rules: DataRule[], includeSelection: boolean) => AssistantContext | null;
const adapters = new Map<string, ContextAdapter>();
export const registerAssistantContext = (name: string, adapter: ContextAdapter) => {
  adapters.set(name, adapter);
  return () => {
    if (adapters.get(name) === adapter) adapters.delete(name);
  };
};
export const emptyContext = (): AssistantContext => ({ pageId: null, draft: false, filters: {}, selections: [] });
function captureDefaultContext(pathname: string, rules: DataRule[], includeSelection: boolean, stale = false, model = 'default'): AssistantContext {
  const w = window as any;
  const match = pathname.match(/^\/appbuilder\/(\d+)\/(edit|view)$/);
  const pageId = match ? Number(match[1]) : Number(w.appBuilderPageId);
  if (!Number.isSafeInteger(pageId) || pageId < 1) return emptyContext();
  const filters: Record<string, string> = {};
  for (const [k, v] of Object.entries(w.appBuilderPageFilters || {}).slice(0, 20)) {
    if (!/token|secret|password|auth/i.test(k) && ['string', 'number', 'boolean'].includes(typeof v)) filters[k.slice(0, 80)] = String(v).slice(0, 200);
  }
  const result: AssistantContext = { pageId, draft: match?.[2] === 'edit', filters, selections: [] };
  if (!includeSelection) return result;
  if (w.capiscoSelectionPageId != null && w.capiscoSelectionPageId !== pageId) return result;
  result.selections = inspectSelection(rules, stale, model).selections;

  return result;
}

/** Local diagnostics only: never serialize this object into a request or history. */
export type SelectionFeedback = {
  selected: number;
  approved: number;
  blocked: number;
  missingKeys: number;
  excess: number;
  complete: boolean;
  reason: 'none' | 'blocked' | 'unbound' | 'missingKeys' | 'limit' | 'ready' | 'stale' | 'adapter' | 'modelBlocked';
};
export const noSelection = (): SelectionFeedback => ({ selected: 0, approved: 0, blocked: 0, missingKeys: 0, excess: 0, complete: false, reason: 'none' });
function findOwner(nodes: any[], id: string): any {
  for (const node of nodes || []) {
    if (node.id === id) return node;
    const nested = findOwner([...(node.components || []), ...(node.containers || [])], id);
    if (nested) return nested;
  }
}
export function selectionBinding(): string {
  const w = window as any,
    store = getAppBuilderStore()?.getState();
  const owner = findOwner(store?.containers || [], w.capiscoSelectedRowOwner);
  const query = owner?.properties?.queryName ? store?.pageQueries?.[owner.properties.queryName] : null;
  return JSON.stringify([
    w.appBuilderPageId,
    owner?.id,
    owner?.dataset,
    owner?.properties?.dataset,
    owner?.properties?.query,
    owner?.properties?.queryName,
    query?.datasetId,
    query?.sql
  ]);
}
export function inspectSelection(
  rules: DataRule[],
  stale = false,
  model = 'default'
): { selections: AssistantContext['selections']; feedback: SelectionFeedback } {
  const w = window as any,
    rows = Array.isArray(w.capiscoSelectedRows) ? w.capiscoSelectedRows : [];
  const feedback = noSelection();
  feedback.selected = rows.length;
  const selections: AssistantContext['selections'] = [];
  if (!rows.length) return { selections, feedback };
  if (stale || (w.capiscoSelectionPageId != null && w.capiscoSelectionPageId !== w.appBuilderPageId)) {
    feedback.reason = 'stale';
    return { selections, feedback };
  }
  const store = getAppBuilderStore()?.getState(),
    owner = findOwner(store?.containers || [], w.capiscoSelectedRowOwner);
  const query = owner?.properties?.queryName ? store?.pageQueries?.[owner.properties.queryName] : null;
  const datasetId = owner?.dataset || owner?.properties?.dataset || query?.datasetId;
  if (datasetId == null || String(datasetId).trim() === '') {
    feedback.reason = 'unbound';
    return { selections, feedback };
  }
  const rule = rules.find(r => r.dataset === String(datasetId) || (r.datasetId != null && String(r.datasetId) === String(datasetId)));
  if (!rule) {
    feedback.reason = 'blocked';
    feedback.blocked = rows.length;
    return { selections, feedback };
  }
  if (!ruleAllowsModel(rule, model)) {
    feedback.reason = 'modelBlocked';
    feedback.blocked = rows.length;
    return { selections, feedback };
  }
  feedback.complete = Boolean(rule.allFields) || rows.every(row => Object.keys(row || {}).every(field => rule.fields.includes(field)));
  for (const row of rows) {
    const keys: Record<string, string | number> = {};
    for (const key of rule.keyColumns) {
      const value = row?.[key];
      if ((typeof value === 'string' && value.trim() && value.length <= 200) || (typeof value === 'number' && Number.isSafeInteger(value))) keys[key] = value;
    }
    if (!rule.keyColumns.length || Object.keys(keys).length !== rule.keyColumns.length) {
      feedback.missingKeys++;
      continue;
    }
    if (selections.length === 3) {
      feedback.excess++;
      continue;
    }
    selections.push({ dataset: rule.dataset, keys, ...(rule.sourceMode === 'PAGE_QUERY' ? { componentId: owner.id } : {}) });
  }
  feedback.approved = selections.length;
  feedback.reason = feedback.missingKeys ? 'missingKeys' : feedback.excess ? 'limit' : 'ready';
  return { selections, feedback };
}

function ruleAllowsModel(rule: DataRule, model: string): boolean {
  return (rule.allowedModels || ['default', 'reasoning', 'local']).includes(model);
}
/** Preserve module adapters; the default grid must never replace their references. */
export function captureAssistantContext(
  pathname: string,
  rules: DataRule[],
  includeSelection: boolean,
  stale = false,
  model = 'default'
): { context: AssistantContext; feedback: SelectionFeedback } {
  for (const adapter of adapters.values()) {
    const context = adapter(pathname, rules, includeSelection);
    if (!context) continue;
    const references = includeSelection && !stale ? approvedReferences(context.selections, rules, model) : [];
    return {
      context: { ...context, selections: references },
      feedback: {
        ...noSelection(),
        approved: references.length,
        reason: stale
          ? 'stale'
          : context.selections.some(ref => rules.some(rule => rule.dataset === ref.dataset && !ruleAllowsModel(rule, model)))
            ? 'modelBlocked'
            : 'adapter'
      }
    };
  }
  return { context: captureDefaultContext(pathname, rules, includeSelection, stale, model), feedback: inspectSelection(rules, stale, model).feedback };
}
export function approvedReferences(references: AssistantContext['selections'], rules: DataRule[], model = 'default'): AssistantContext['selections'] {
  return (references || [])
    .filter(reference => {
      const rule = rules.find(r => r.dataset === reference.dataset);
      return (
        rule &&
        ruleAllowsModel(rule, model) &&
        (rule.sourceMode !== 'PAGE_QUERY' ||
          (typeof reference.componentId === 'string' && reference.componentId.trim() && reference.componentId.length <= 200)) &&
        rule.keyColumns.length > 0 &&
        Object.keys(reference.keys || {}).length === rule.keyColumns.length &&
        rule.keyColumns.every(key => {
          const value = reference.keys[key];
          return (typeof value === 'string' && value.trim() && value.length <= 200) || (typeof value === 'number' && Number.isSafeInteger(value));
        })
      );
    })
    .slice(0, 3)
    .map(reference => ({ dataset: reference.dataset, keys: { ...reference.keys }, ...(reference.componentId ? { componentId: reference.componentId } : {}) }));
}
export function captureContext(pathname: string, rules: DataRule[], includeSelection: boolean, model = 'default'): AssistantContext {
  return captureAssistantContext(pathname, rules, includeSelection, false, model).context;
}

/** Modules register a live reference supplier; the provider owns no module state. */
export function useAssistantContextAdapter(name: string, adapter: ContextAdapter) {
  const latest = useRef(adapter);
  latest.current = adapter;
  useEffect(() => registerAssistantContext(name, (...args) => latest.current(...args)), [name]);
}

export const notifyAssistantContextChanged = () => document.dispatchEvent(new CustomEvent('assistant-context-changed'));

export function canonical(value: unknown): string {
  const sort = (v: any): any =>
    Array.isArray(v)
      ? v.map(sort)
      : v && typeof v === 'object'
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map(k => [k, sort(v[k])])
          )
        : v;
  return JSON.stringify(sort(value));
}
export function editorMatches(before: unknown): boolean {
  const store = getAppBuilderStore()?.getState();
  if (!store) return false;
  try {
    return canonical(JSON.parse(store.buildLayoutJson())) === canonical(before);
  } catch {
    return false;
  }
}
