/**
 * Widget catalog for the App Builder MCP tools (list_widgets, describe_widget), one source file per widget in
 * catalog/widgets/<type>.json; the backend build merges catalog/ into the served widget-catalog.json.
 * Pure functions only: the mechanical half (label, category, createNew() defaults, events) is checked against the
 * registry passed in, the semantic half (purpose, property meanings, examples, pitfalls) is hand-written.
 */

export interface CatalogModule {
  type: string;
  label: string;
  category: string;
  createNew: () => Record<string, any>;
  availableEvents?: { name: string; description?: string; parameters?: string[] }[];
}

export type PropertyType =
  | 'string' | 'number' | 'boolean' | 'json-array' | 'json-object' | 'enum' | 'binding';

/** One property as served: `default` and `setByCreateNew` are mechanical, the rest is written by hand. */
export interface CatalogProperty {
  name: string;
  in: 'properties' | 'component';
  type: PropertyType;
  default: unknown;
  setByCreateNew: boolean;
  required: boolean;
  description: string;
  values?: (string | number | boolean)[];
  structure?: unknown;
}

/** One widget file = the served catalog entry. */
export interface CatalogWidget {
  type: string;
  label: string;
  category: string;
  purpose: string;
  data: {
    needsQuery: boolean;
    queryProperty?: string | null;
    expects: 'one row' | 'many rows' | 'none';
    fields?: { property: string; meaning: string; required: boolean }[];
    notes?: string;
  };
  properties: CatalogProperty[];
  events: {
    emits: string[];
    listensTo: string[];
    eventHandlers: { name: string; description: string; parameters: string[] }[];
  };
  minimalExample: Record<string, any> | null;
  fullExample: Record<string, any> | null;
  pitfalls: string[];
}

/** The catalog/ folder: index.json (version + widget order), the shared sections and the widget files. */
export interface CatalogSources {
  index: { version: number; widgets: string[] };
  common?: unknown;
  layout: unknown;
  queries: unknown;
  widgets: Record<string, CatalogWidget>;
}

/** Keys of createNew() that are identity/placement, not configuration (the layout section explains them). */
const PLACEMENT_KEYS = new Set([
  'id', 'type', 'position', 'gridX', 'gridY', 'gridWidth', 'gridHeight',
  'width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight', 'resizable',
  'column', 'columnSpan', 'columnRow', 'columnRowSpan', 'flowHeight'
]);

export interface DefaultKey {
  name: string;
  in: 'properties' | 'component';
  value: unknown;
}

/** createNew() with a frozen clock: some templates derive ids from Date.now(), which would never be stable. */
function stableTemplate(mod: CatalogModule): Record<string, any> {
  const realNow = Date.now;
  Date.now = () => 0;
  try {
    return mod.createNew() || {};
  } finally {
    Date.now = realNow;
  }
}

/** Configuration keys a module's createNew() sets, with their default values. */
export function defaultKeys(mod: CatalogModule): DefaultKey[] {
  const tpl = stableTemplate(mod);
  const keys: DefaultKey[] = [];
  Object.entries(tpl).forEach(([k, v]) => {
    if (k === 'properties' || PLACEMENT_KEYS.has(k)) return;
    keys.push({ name: k, in: 'component', value: v });
  });
  Object.entries(tpl.properties || {}).forEach(([k, v]) => {
    keys.push({ name: k, in: 'properties', value: v });
  });
  return keys;
}

/** Stable JSON value of a default (functions/undefined dropped). */
function plain(v: unknown): unknown {
  return v === undefined ? null : JSON.parse(JSON.stringify(v));
}

/** The served entry of a module: mechanical fields from the registry, hand-written fields from the file. */
export function catalogEntry(m: CatalogModule, file?: CatalogWidget): CatalogWidget {
  const defaults = defaultKeys(m);
  const byName = new Map(defaults.map((k) => [k.name, k]));
  const documented = new Map((file?.properties || []).map((p) => [p.name, p]));
  // createNew() order first, then further documented keys in file order
  const order = [...defaults.map((k) => k.name), ...[...documented.keys()].filter((n) => !byName.has(n))];
  const properties = [...new Set(order)].map((name) => {
    const p = documented.get(name);
    const k = byName.get(name);
    const out: CatalogProperty = {
      name,
      in: k ? k.in : (p?.in || 'properties'),
      type: p?.type ?? 'string',
      default: k ? plain(k.value) : (p && !p.setByCreateNew ? plain(p.default) : null),
      setByCreateNew: !!k,
      required: !!p?.required,
      description: p?.description ?? ''
    };
    if (p?.values) out.values = p.values;
    if (p?.structure !== undefined) out.structure = p.structure;
    return out;
  });
  return {
    type: m.type,
    label: m.label,
    category: m.category,
    purpose: file?.purpose ?? '',
    data: file?.data ?? { needsQuery: false, expects: 'none' },
    properties,
    events: {
      emits: file?.events?.emits || [],
      listensTo: file?.events?.listensTo || [],
      eventHandlers: (m.availableEvents || []).map((e) => ({
        name: e.name,
        description: e.description || '',
        parameters: e.parameters || []
      }))
    },
    minimalExample: file?.minimalExample ?? null,
    fullExample: file?.fullExample ?? null,
    pitfalls: file?.pitfalls || []
  };
}

/** What is wrong between registry and catalog sources; empty = consistent. */
export function catalogProblems(modules: CatalogModule[], src: CatalogSources): string[] {
  const problems: string[] = [];
  const registered = modules.map((m) => m.type);
  modules.forEach((m) => {
    const file = src.widgets[m.type];
    if (!file) {
      problems.push(`widget "${m.type}" is registered but has no catalog/widgets/${m.type}.json`);
      return;
    }
    const documented = new Map(file.properties.map((p) => [p.name, p]));
    defaultKeys(m).forEach((k) => {
      const p = documented.get(k.name);
      if (!p || !p.description) {
        problems.push(`widget "${m.type}": default ${k.in === 'component' ? 'component key' : 'property'} "${k.name}" from createNew() is not documented`);
      }
    });
    if (!file.purpose || !file.minimalExample) {
      problems.push(`widget "${m.type}": purpose and minimalExample are required`);
    } else if (file.minimalExample.type !== m.type) {
      problems.push(`widget "${m.type}": minimalExample.type must be "${m.type}"`);
    }
    if (file.fullExample && file.fullExample.type !== m.type) {
      problems.push(`widget "${m.type}": fullExample.type must be "${m.type}"`);
    }
    if (JSON.stringify(catalogEntry(m, file)) !== JSON.stringify(file)) {
      problems.push(`widget "${m.type}": label, category, createNew() defaults or events are out of date`);
    }
  });
  Object.keys(src.widgets).forEach((t) => {
    if (!registered.includes(t)) problems.push(`widget "${t}" has a catalog file but is no longer registered`);
  });
  if (JSON.stringify(src.index.widgets) !== JSON.stringify(registered)) {
    problems.push('catalog/index.json "widgets" must list the registered types in registry (palette) order');
  }
  return problems;
}

/** The served catalog, merged like the backend build does (widgets in index order). */
export function buildWidgetCatalog(src: CatalogSources) {
  return {
    version: src.index.version,
    ...(src.common !== undefined ? { common: src.common } : {}),
    layout: src.layout,
    queries: src.queries,
    widgets: src.index.widgets.map((t) => src.widgets[t])
  };
}

/** JSON text of a source file: 2-space indent, short values packed onto shared lines of up to `width` characters. */
export function catalogText(value: unknown, width = 140): string {
  const render = (v: unknown, indent: string): string => {
    const flat = JSON.stringify(v);
    if (v === null || typeof v !== 'object' || indent.length + flat.length <= width) return flat;
    const inner = indent + '  ';
    const parts = Array.isArray(v)
      ? v.map((x) => render(x, inner))
      : Object.entries(v as Record<string, unknown>).map(([k, x]) => `${JSON.stringify(k)}: ${render(x, inner)}`);
    if (!parts.length) return flat;
    const lines: string[] = [];
    parts.forEach((part) => {
      const last = lines.length - 1;
      const fits = last >= 0 && !part.includes('\n') && !lines[last].includes('\n')
        && lines[last].length + part.length + 2 <= width;
      if (fits) lines[last] += `, ${part}`;
      else lines.push(inner + part);
    });
    return Array.isArray(v) ? `[\n${lines.join(',\n')}\n${indent}]` : `{\n${lines.join(',\n')}\n${indent}}`;
  };
  return render(value, '') + '\n';
}

/** Mechanical half only - used to draft the file of a new widget. */
export function mechanicalDump(modules: CatalogModule[]) {
  return modules.map((m) => ({
    type: m.type,
    label: m.label,
    category: m.category,
    defaults: defaultKeys(m).map((k) => ({ name: k.name, in: k.in, value: plain(k.value) })),
    events: (m.availableEvents || []).map((e) => e.name)
  }));
}
