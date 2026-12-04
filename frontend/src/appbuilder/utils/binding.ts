import { useEffect, useMemo, useState } from 'react';
import { useRowBinding } from './rowContext';
import { useDrawer } from './drawerContext';
import { useAppBuilderStore } from '../store';
import { ContainerComponent } from '../types';
import { debugBindingError } from './debugLog';
import { evaluateSafeExpression } from './safeExpression';

/**
 * Data binding for widget string properties in viewer mode: {{selection.x}}, {{queries.name.data}}, {{params.id}},
 * {{user.username}}, {{vars.x}}, {{row.x}} and {{drawer.x}} are resolved. A string that is only a placeholder yields the raw value, otherwise it is
 * interpolated.
 */

export interface BindingContext {
  selection: any;
  inputs?: Record<string, unknown>;
  selectionMeta?: { rows: any[]; owner?: string; pageId?: string; currentPageId?: string };
  queries: Record<string, { data: any[]; loading?: boolean; error?: any; truncated?: boolean }>;
  params: Record<string, string>;
  user: { username?: string; roles?: string[]; groups?: string[] } | null;
  vars: Record<string, any>;
  /** The record of the enclosing repeated container, if any. */
  row?: Record<string, any> | null;
  /** detail.data of the event that opened the enclosing drawer container, if any. */
  drawer?: Record<string, any> | null;
  /** A report's resolved parameters and title: {{report.period.label}}, {{report.title}}. */
  report?: Record<string, any> | null;
}

const BINDING_PATTERN = /\{\{\s*([^}]+?)\s*\}\}/g;

/** Path access including array indices: a.b[0].c */
const getPath = (root: any, path: string): any => {
  const parts = path
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .filter(Boolean);
  let current = root;
  for (const part of parts) {
    if (current === null || current === undefined) return undefined;
    // Never the prototype chain: a path reads data, not the functions behind it.
    if (part === '__proto__' || part === 'constructor' || part === 'prototype') return undefined;
    current = current[part];
  }
  return current;
};

const resolvePath = (ctx: BindingContext, rawPath: string): any => {
  const path = rawPath.trim();
  if (path === 'row' || path.startsWith('row.') || path.startsWith('row[')) return getPath({ row: ctx.row ?? null }, path);
  if (path === 'drawer' || path.startsWith('drawer.') || path.startsWith('drawer[')) return getPath({ drawer: ctx.drawer ?? null }, path);
  if (path.startsWith('inputs')) return getPath({ inputs: ctx.inputs || {} }, path);
  if (path.startsWith('selection')) return getPath({ selection: ctx.selection }, path);
  if (path.startsWith('queries')) return getPath({ queries: ctx.queries }, path);
  if (path.startsWith('params')) return getPath({ params: ctx.params }, path);
  if (path.startsWith('user')) return getPath({ user: ctx.user }, path);
  if (path.startsWith('vars')) return getPath({ vars: ctx.vars }, path);
  if (path === 'report' || path.startsWith('report.')) return getPath({ report: ctx.report ?? (window as any).appBuilderReport ?? {} }, path);
  // Alias for the EventManager/referenceResolver spelling
  if (path.startsWith('variables')) return getPath({ variables: ctx.vars }, path);
  return undefined;
};

/** A pure path expression (a.b[0].c) - then no JS eval is needed. */
const PATH_ONLY = /^[a-zA-Z_$][\w$]*(\.[\w$]+|\[\d+\])*$/;

export interface BindingEvalResult {
  value: any;
  error?: string;
}

/**
 * Evaluates one {{...}} expression: plain paths use the fast resolver (unknown -> undefined), anything else goes through
 * safeExpression with selection, queries, params, user and vars, e.g. {{ selection.amount.toFixed(2) }}.
 */
export const evaluateBindingExpression = (expr: string, ctx: BindingContext): BindingEvalResult => {
  const trimmed = expr.trim();
  if (!trimmed) return { value: undefined };
  if (PATH_ONLY.test(trimmed)) {
    return { value: resolvePath(ctx, trimmed) };
  }
  try {
    // No eval: the restricted grammar of safeExpression - data can be compared and shown, never run.
    const value = evaluateSafeExpression(trimmed, {
      selection: ctx.selection,
      queries: ctx.queries,
      params: ctx.params,
      user: ctx.user,
      vars: ctx.vars,
      variables: ctx.vars,
      row: ctx.row ?? null,
      inputs: ctx.inputs || {},
      drawer: ctx.drawer ?? null,
      report: ctx.report ?? (window as any).appBuilderReport ?? {}
    });
    return { value };
  } catch (e: any) {
    return { value: undefined, error: e?.message || String(e) };
  }
};

export const resolveBindingString = (value: string, ctx: BindingContext): any => {
  const single = value.match(/^\{\{\s*([^}]+?)\s*\}\}$/);
  if (single) {
    const result = evaluateBindingExpression(single[1], ctx);
    if (result.error) debugBindingError(single[1].trim(), result.error);
    return result.value === undefined ? '' : result.value;
  }
  return value.replace(BINDING_PATTERN, (_, path) => {
    const result = evaluateBindingExpression(path, ctx);
    if (result.error) debugBindingError(String(path).trim(), result.error);
    const resolved = result.value;
    if (resolved === undefined || resolved === null) return '';
    return typeof resolved === 'object' ? JSON.stringify(resolved) : String(resolved);
  });
};

export const resolveDeep = (value: any, ctx: BindingContext): any => {
  if (typeof value === 'string') {
    return value.includes('{{') ? resolveBindingString(value, ctx) : value;
  }
  if (Array.isArray(value)) {
    return value.map(item => resolveDeep(item, ctx));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const key of Object.keys(value)) {
      out[key] = resolveDeep(value[key], ctx);
    }
    return out;
  }
  return value;
};

/** Resolves all bindings in a widget's content + properties (non-mutating). */
export const resolveComponentBindings = (component: ContainerComponent, ctx: BindingContext): ContainerComponent => {
  const needsWork = JSON.stringify({ c: component.content, p: component.properties }).includes('{{');
  if (!needsWork) return component;
  return {
    ...component,
    content: typeof component.content === 'string' ? resolveBindingString(component.content, ctx) : component.content,
    properties: resolveDeep(component.properties || {}, ctx)
  };
};

/**
 * Inside a repeated container: fixes {{row.<path>}} in a value (e.g. a
 * widget's event handlers) to this instance's record. Every other placeholder
 * stays for the EventManager, which resolves it when the action runs.
 */
const ROW_ONLY = /\{\{\s*(row(?:\.[\w$]+|\[\d+\])*)\s*\}\}/g;
export const resolveRowBindings = (value: any, row: Record<string, any> | null | undefined): any => {
  if (!row) return value;
  if (typeof value === 'string') {
    if (!value.includes('{{')) return value;
    return value.replace(ROW_ONLY, (_, path) => {
      const resolved = getPath({ row }, path);
      const text = resolved === undefined || resolved === null ? '' : typeof resolved === 'object' ? JSON.stringify(resolved) : String(resolved);
      // A value is data: braces in it must not turn into a binding when the action resolves its configuration.
      return text.replace(/\{\{/g, '{\u200b{');
    });
  }
  if (Array.isArray(value)) return value.map(item => resolveRowBindings(item, row));
  if (value && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const key of Object.keys(value)) out[key] = resolveRowBindings(value[key], row);
    return out;
  }
  return value;
};

/** Script source of a runJavaScript action: it reads data through its `context` argument, never as spliced text. */
const isScriptKey = (handler: any, key: string) => handler?.actionType === 'runJavaScript' && (key === 'code' || key === 'script');

/** Like resolveRowBindings for a list of event handlers, leaving script source untouched. */
export const resolveHandlerRowBindings = (handlers: any, row: Record<string, any> | null | undefined): any => {
  if (!row || !Array.isArray(handlers)) return resolveRowBindings(handlers, row);
  return handlers.map(handler => {
    if (!handler || typeof handler !== 'object' || !handler.config) return resolveRowBindings(handler, row);
    const config: Record<string, any> = {};
    for (const key of Object.keys(handler.config)) {
      config[key] = isScriptKey(handler, key) ? handler.config[key] : resolveRowBindings(handler.config[key], row);
    }
    const { config: _ignored, ...rest } = handler;
    return { ...resolveRowBindings(rest, row), config };
  });
};

/** Resolves an action's configuration; the source of a runJavaScript action stays as written. */
export const resolveActionConfig = (handler: any, ctx: BindingContext): any => {
  const config = handler?.config;
  if (!config || typeof config !== 'object' || Array.isArray(config)) return resolveDeep(config, ctx);
  const out: Record<string, any> = {};
  for (const key of Object.keys(config)) out[key] = isScriptKey(handler, key) ? config[key] : resolveDeep(config[key], ctx);
  return out;
};

/**
 * {{vars.x}} / {{variables.x}}: Builder variables of the store (e.g. a button's
 * resultVariable) on top of the window-level variables used so far.
 */
const withStoreVariables = (storeVariables: Record<string, any> | null | undefined): Record<string, any> => {
  const base = (window as any).appBuilderVars ?? (window as any);
  if (!storeVariables || Object.keys(storeVariables).length === 0) return base;
  return Object.assign(Object.create(base), storeVariables);
};

function selectionMetadata(): NonNullable<BindingContext['selectionMeta']> {
  const w = window as any;
  return {
    rows: Array.isArray(w.capiscoSelectedRows) ? w.capiscoSelectedRows : [],
    owner: typeof w.capiscoSelectedRowOwner === 'string' ? w.capiscoSelectedRowOwner : undefined,
    pageId: w.capiscoSelectionPageId == null ? undefined : String(w.capiscoSelectionPageId),
    currentPageId: w.appBuilderPageId == null ? undefined : String(w.appBuilderPageId)
  };
}

const readUser = (): BindingContext['user'] => {
  try {
    return JSON.parse(localStorage.getItem('user_data') || 'null');
  } catch (e) {
    return null;
  }
};

/**
 * Returns the current binding context and re-renders on selection,
 * variable and query changes.
 */
export const useBindingContext = (): BindingContext => {
  const queryStates = useAppBuilderStore((state: any) => state.queryStates ?? state.pageQueryStates ?? null);
  const getQueryState = useAppBuilderStore((state: any) => state.getQueryState);
  const pageQueries = useAppBuilderStore((state: any) => state.pageQueries ?? {});
  const storeVariables = useAppBuilderStore((state: any) => state.variables);
  const [tick, setTick] = useState(0);
  const row = useRowBinding();
  const drawer = useDrawer()?.data ?? null;

  useEffect(() => {
    const bump = () => setTick(t => t + 1);
    document.addEventListener('appbuilder-selection-changed', bump);
    // Grids announce membership changes even if the leading detail row stays
    // the same. Visibility bindings must react when one row becomes many.
    document.addEventListener('assistant-context-changed', bump);
    document.addEventListener('row-selected', bump);
    document.addEventListener('appbuilder-input-changed', bump);
    // {{params.x}} must follow a page parameter written by the page (row selection, select).
    document.addEventListener('page-param-changed', bump);
    window.addEventListener('appbuilder-data-changed', bump as EventListener);
    document.addEventListener('appbuilder-data-changed', bump);
    return () => {
      document.removeEventListener('appbuilder-selection-changed', bump);
      document.removeEventListener('assistant-context-changed', bump);
      document.removeEventListener('row-selected', bump);
      document.removeEventListener('appbuilder-input-changed', bump);
      document.removeEventListener('page-param-changed', bump);
      window.removeEventListener('appbuilder-data-changed', bump as EventListener);
      document.removeEventListener('appbuilder-data-changed', bump);
    };
  }, []);

  return useMemo(() => {
    const queries: BindingContext['queries'] = {};
    Object.keys(pageQueries || {}).forEach(name => {
      const state = typeof getQueryState === 'function' ? getQueryState(name) : undefined;
      queries[name] = { data: state?.data ?? [], loading: !state || !!state.isLoading, error: state?.error, truncated: state?.truncated === true };
    });
    return {
      selection: (window as any).capiscoSelectedRow ?? null,
      selectionMeta: selectionMetadata(),
      inputs: (window as any).appBuilderActionInputs || {},
      queries,
      params: (window as any).appBuilderPageParams ?? {},
      user: readUser(),
      vars: withStoreVariables(storeVariables),
      row,
      drawer,
      // tick forces recomputation on events
      _tick: tick
    } as BindingContext & { _tick: number };
  }, [pageQueries, getQueryState, queryStates, tick, row, drawer, storeVariables]);
};

/**
 * Binding context outside of React (e.g. EventManager actions).
 * Reads the current store state directly.
 */
export const getBindingContextSnapshot = (): BindingContext => {
  const state: any = useAppBuilderStore.getState();
  const queries: BindingContext['queries'] = {};
  Object.keys(state.pageQueries || {}).forEach(name => {
    const qs = typeof state.getQueryState === 'function' ? state.getQueryState(name) : undefined;
    queries[name] = { data: qs?.data ?? [], loading: !qs || !!qs.isLoading, error: qs?.error, truncated: qs?.truncated === true };
  });
  return {
    selection: (window as any).capiscoSelectedRow ?? null,
    selectionMeta: selectionMetadata(),
    inputs: (window as any).appBuilderActionInputs || {},
    queries,
    params: (window as any).appBuilderPageParams ?? {},
    user: (() => {
      try {
        return JSON.parse(localStorage.getItem('user_data') || 'null');
      } catch (e) {
        return null;
      }
    })(),
    vars: withStoreVariables(state.variables)
  };
};
