import { Container, ContainerComponent } from '../types';

export type LineageColumn = 'input' | 'query' | 'widget' | 'action';
export type LineageHealth = 'ok' | 'unused' | 'broken';

export interface LineageNode {
  id: string;
  column: LineageColumn;
  kind: 'param' | 'filter' | 'query' | 'dataset' | 'widget' | 'action';
  label: string;
  subtitle?: string;
  health: LineageHealth;
  containerId?: string;
  componentId?: string;
  queryName?: string;
}

export interface LineageEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  broken?: boolean;
}

export interface PageLineageGraph {
  nodes: LineageNode[];
  edges: LineageEdge[];
  summary: {
    inputs: number;
    queries: number;
    widgets: number;
    actions: number;
    brokenRefs: number;
    unusedQueries: number;
  };
  /** All role names referenced via visibleRoles across containers and widgets. */
  referencedRoles: string[];
  /** All {{params.*}} or ${param.*} keys referenced on the page. */
  referencedParams: string[];
}

const BINDING_QUERY_RE = /\{\{\s*queries\.([A-Za-z0-9_-]+)/g;
const BINDING_PARAM_RE = /\{\{\s*params\.([A-Za-z0-9_-]+)|\$\{\s*param\.([A-Za-z0-9_-]+)/g;
const BINDING_FILTER_RE = /\{\{\s*filters\.([A-Za-z0-9_-]+)|\$\{\s*filter\.([A-Za-z0-9_-]+)/g;

const collectMatches = (text: string, regex: RegExp): string[] => {
  const out = new Set<string>();
  regex.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const val = m[1] || m[2];
    if (val) out.add(val);
  }
  return Array.from(out);
};

const safeStringify = (value: unknown): string => {
  try {
    return JSON.stringify(value ?? '');
  } catch {
    return '';
  }
};

const extractComponentEvents = (component: ContainerComponent): Array<{ trigger: string; type: string; target?: string; queryName?: string }> => {
  const ev: any = (component as any).events;
  const result: Array<{ trigger: string; type: string; target?: string; queryName?: string }> = [];
  if (Array.isArray(ev)) {
    ev.forEach((item: any) => {
      if (!item) return;
      result.push({
        trigger: item.event || item.trigger || 'onEvent',
        type: item.action || item.type || 'action',
        target: item.targetComponentId || item.targetPage || item.url,
        queryName: item.queryName || item.config?.queryName
      });
    });
  } else if (ev && typeof ev === 'object') {
    Object.entries(ev).forEach(([trigger, list]) => {
      if (!Array.isArray(list)) return;
      list.forEach((item: any) => {
        if (!item) return;
        result.push({
          trigger,
          type: item.type || item.action || 'action',
          target: item.config?.targetComponentId || item.config?.page || item.config?.url || item.config?.variableName,
          queryName: item.config?.queryName
        });
      });
    });
  }
  return result;
};

/**
 * Builds a deterministic 4-column Data & Event Lineage Graph
 * from the real Capisco layout document (containers, queries, settings).
 */
export const analyzePageLineage = (layout: {
  containers?: Container[];
  queries?: Array<{ name?: string; sql?: string; provider?: string; [k: string]: any }>;
  settings?: Record<string, any>;
}): PageLineageGraph => {
  const containers = Array.isArray(layout.containers) ? layout.containers : [];
  const rawQueries = Array.isArray(layout.queries) ? layout.queries : [];

  const nodeMap = new Map<string, LineageNode>();
  const edgeMap = new Map<string, LineageEdge>();
  const referencedRoles = new Set<string>();
  const referencedParams = new Set<string>();
  const usedQueries = new Set<string>();
  const declaredQueries = new Set<string>();

  const addNode = (node: LineageNode) => {
    if (!nodeMap.has(node.id)) nodeMap.set(node.id, node);
  };

  const addEdge = (from: string, to: string, label?: string, broken?: boolean) => {
    const id = `${from}=>${to}:${label || ''}`;
    if (!edgeMap.has(id)) edgeMap.set(id, { id, from, to, label, broken });
  };

  const registerRoles = (raw?: string) => {
    if (!raw || typeof raw !== 'string') return;
    raw.split(',').map((r) => r.trim()).filter(Boolean).forEach((r) => referencedRoles.add(r));
  };

  // 1. Register declared named page queries
  rawQueries.forEach((q) => {
    if (!q?.name) return;
    declaredQueries.add(q.name);
    const qId = `query:${q.name}`;
    addNode({
      id: qId,
      column: 'query',
      kind: 'query',
      label: q.name,
      subtitle: q.provider ? `provider: ${q.provider}` : 'Page SQL query',
      health: 'ok',
      queryName: q.name
    });

    const qText = safeStringify(q);
    // Track inter-query dependencies (contextQuery, derive.from, or {{queries.*}})
    const depQueries = new Set<string>();
    if (typeof q.contextQuery === 'string' && q.contextQuery.trim()) {
      depQueries.add(q.contextQuery.trim());
    }
    if (typeof q.derive?.from === 'string' && q.derive.from.trim()) {
      depQueries.add(q.derive.from.trim());
    }
    collectMatches(qText, BINDING_QUERY_RE).forEach((refQ) => {
      if (refQ !== q.name) depQueries.add(refQ);
    });
    depQueries.forEach((depName) => {
      usedQueries.add(depName);
      addEdge(`query:${depName}`, qId, q.derive?.from === depName ? 'derive' : 'context');
    });

    collectMatches(qText, BINDING_PARAM_RE).forEach((param) => {
      referencedParams.add(param);
      const pId = `param:${param}`;
      addNode({ id: pId, column: 'input', kind: 'param', label: `params.${param}`, subtitle: 'URL / Context Param', health: 'ok' });
      addEdge(pId, qId, 'param');
    });
    collectMatches(qText, BINDING_FILTER_RE).forEach((flt) => {
      const fId = `filter:${flt}`;
      addNode({ id: fId, column: 'input', kind: 'filter', label: `\${filter.${flt}}`, subtitle: 'Runtime Filter', health: 'ok' });
      addEdge(fId, qId, 'filter');
    });
  });

  // 2. Traverse containers & widgets
  containers.forEach((container, cIdx) => {
    registerRoles((container as any).visibleRoles);
    const sectionName = container.disclosureTitle || (container as any).title || `Section ${cIdx + 1}`;

    if (container.repeatQuery) {
      usedQueries.add(container.repeatQuery);
      if (!declaredQueries.has(container.repeatQuery)) {
        addNode({
          id: `query:${container.repeatQuery}`,
          column: 'query',
          kind: 'query',
          label: container.repeatQuery,
          subtitle: 'Missing query definition!',
          health: 'broken',
          queryName: container.repeatQuery
        });
      }
    }

    (container.components || []).forEach((comp) => {
      const props: any = comp.properties || (comp as any).props || {};
      registerRoles(props.visibleRoles);

      const wId = `widget:${comp.id}`;
      const label =
        (typeof props.title === 'string' && props.title.trim()) ||
        (typeof props.label === 'string' && props.label.trim()) ||
        comp.type;

      let widgetBroken = false;
      const serialized = safeStringify({ properties: props, content: comp.content });

      // Direct queryName / pageQuery reference
      const directQueries = new Set<string>();
      if (typeof props.queryName === 'string' && props.queryName.trim()) directQueries.add(props.queryName.trim());
      if (typeof props.pageQuery === 'string' && props.pageQuery.trim()) directQueries.add(props.pageQuery.trim());
      collectMatches(serialized, BINDING_QUERY_RE).forEach((qName) => directQueries.add(qName));

      directQueries.forEach((qName) => {
        usedQueries.add(qName);
        const qId = `query:${qName}`;
        const missing = !declaredQueries.has(qName);
        if (missing) {
          widgetBroken = true;
          addNode({
            id: qId,
            column: 'query',
            kind: 'query',
            label: qName,
            subtitle: 'Missing query definition!',
            health: 'broken',
            queryName: qName
          });
        }
        addEdge(qId, wId, 'data', missing);
      });

      // Dataset references (datasetId)
      if (props.datasetId) {
        const dsKey = String(props.datasetId);
        const dsId = `dataset:${dsKey}`;
        addNode({
          id: dsId,
          column: 'query',
          kind: 'dataset',
          label: props.datasetName || `Dataset #${dsKey}`,
          subtitle: 'Bound Dataset',
          health: 'ok'
        });
        addEdge(dsId, wId, 'dataset');
      }

      // Params & filters referenced directly in widget
      collectMatches(serialized, BINDING_PARAM_RE).forEach((param) => {
        referencedParams.add(param);
        const pId = `param:${param}`;
        addNode({ id: pId, column: 'input', kind: 'param', label: `params.${param}`, subtitle: 'URL / Context Param', health: 'ok' });
        addEdge(pId, wId, 'param');
      });
      collectMatches(serialized, BINDING_FILTER_RE).forEach((flt) => {
        const fId = `filter:${flt}`;
        addNode({ id: fId, column: 'input', kind: 'filter', label: `\${filter.${flt}}`, subtitle: 'Runtime Filter', health: 'ok' });
        addEdge(fId, wId, 'filter');
      });

      // Container repeatQuery flows into its widgets
      if (container.repeatQuery) {
        addEdge(`query:${container.repeatQuery}`, wId, 'repeat', !declaredQueries.has(container.repeatQuery));
      }

      addNode({
        id: wId,
        column: 'widget',
        kind: 'widget',
        label,
        subtitle: `${comp.type} · ${sectionName}`,
        health: widgetBroken ? 'broken' : 'ok',
        containerId: container.id,
        componentId: comp.id
      });

      // Events & actions emitted by widget
      const events = extractComponentEvents(comp);
      events.forEach((ev, idx) => {
        const aId = `action:${comp.id}:${idx}`;
        const targetLabel = ev.queryName ? `→ query:${ev.queryName}` : ev.target ? `→ ${ev.target}` : ev.trigger;
        let actionBroken = false;
        if (ev.queryName && !declaredQueries.has(ev.queryName)) {
          actionBroken = true;
        }
        addNode({
          id: aId,
          column: 'action',
          kind: 'action',
          label: `${ev.trigger}: ${ev.type}`,
          subtitle: targetLabel,
          health: actionBroken ? 'broken' : 'ok',
          containerId: container.id,
          componentId: comp.id
        });
        addEdge(wId, aId, ev.trigger, actionBroken);
        if (ev.queryName) {
          usedQueries.add(ev.queryName);
        }
      });
    });
  });

  // 3. Mark unused declared queries
  let unusedQueries = 0;
  declaredQueries.forEach((qName) => {
    if (!usedQueries.has(qName)) {
      const node = nodeMap.get(`query:${qName}`);
      if (node && node.health === 'ok') {
        node.health = 'unused';
        node.subtitle = 'Unused — not referenced by any widget';
        unusedQueries++;
      }
    }
  });

  const nodes = Array.from(nodeMap.values());
  const edges = Array.from(edgeMap.values());
  const brokenRefs = nodes.filter((n) => n.health === 'broken').length;

  return {
    nodes,
    edges,
    summary: {
      inputs: nodes.filter((n) => n.column === 'input').length,
      queries: nodes.filter((n) => n.column === 'query').length,
      widgets: nodes.filter((n) => n.column === 'widget').length,
      actions: nodes.filter((n) => n.column === 'action').length,
      brokenRefs,
      unusedQueries
    },
    referencedRoles: Array.from(referencedRoles),
    referencedParams: Array.from(referencedParams)
  };
};
