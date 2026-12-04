import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CustomFilterProps } from 'ag-grid-react';
import { useGridFilter } from 'ag-grid-react';
import type { DoesFilterPassParams, IRowNode } from 'ag-grid-community';
import i18next from 'i18next';
import { translate } from '../../../utils/translate';
import { resolveI18n } from '../../../utils/textResolve';
import { tenantDisplay } from '../../../utils/tenants';
import { countryAlpha2, countryName } from '../../../components/country/CountryValue';
import { findMappingItem, loadMappingItems } from '../../../services/mappingListCache';
import type { MappingItemDto } from '../../../services/MappingListService';
import { BadgeRenderer } from './renderers/BadgeRenderer';
import { FlagRenderer } from './renderers/FlagRenderer';
import { TenantRenderer } from './renderers/TenantRenderer';
import { ValueMappingRenderer } from './renderers/ValueMappingRenderer';
import {
  buildEntries,
  countValues,
  entriesFromMappings,
  FilterValue,
  matchesSearch,
  MappingLike,
  modelFromSelection,
  modelPasses,
  selectedKeys,
  ValueCount,
  ValueEntry,
  ValuesModel,
  VALUES_CAP
} from '../utils/valuesFilter';

/**
 * What the tile hands every value-list filter through AG Grid's `context`.
 *
 * The filter itself does not know whether the tile holds its whole result or
 * pages on the server - the tile does, so it answers.
 */
export interface ValuesFilterContext {
  /** True when the rows in the grid are the tile's whole result (count them). */
  valuesHoldAll?: () => boolean;
  /**
   * The column's values from the server under the other column filters; null
   * when the tile cannot ask (named page query, external data source).
   */
  loadDistinctValues?: (field: string, otherModel: Record<string, any> | null) => Promise<{ values: ValueCount[]; capped: boolean } | null>;
}

/** What useTableColumns puts into filterParams. */
export interface ValuesFilterParams {
  valueMappings?: MappingLike[];
  mappingListId?: string;
}

type Props = CustomFilterProps<any, ValuesFilterContext, any> & { valuesFilter?: ValuesFilterParams };

/** The renderers a value can be drawn with as the cell draws it. */
const RENDERERS: Record<string, React.FC<any>> = {
  ValueMappingRenderer,
  BadgeRenderer,
  FlagRenderer,
  TenantRenderer
};

/** At most this many lines are drawn; the search narrows the rest. */
const MAX_LINES = VALUES_CAP;

/** A text condition in words, for the notice above the list. */
const describeCondition = (model: any): string => {
  if (!model || typeof model !== 'object') return '';
  const parts: any[] = Array.isArray(model.conditions) ? model.conditions : [model];
  return parts.map(part => `${String(part.type ?? '')} ${part.filter ?? part.dateFrom ?? ''}`.trim()).join(` ${model.operator ?? ''} `);
};

export const ValuesFilter: React.FC<Props> = props => {
  const { model, onModelChange, getValue, api, colDef, column, context, doesRowPassOtherFilter, valuesFilter } = props;
  const field = String(colDef?.field ?? column?.getColId?.() ?? '');
  const [entries, setEntries] = useState<ValueEntry[] | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'failed' | 'capped'>('idle');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [containsText, setContainsText] = useState(model?.filterType === 'text' && model?.type === 'contains' ? String(model.filter ?? '') : '');
  const [listItems, setListItems] = useState<MappingItemDto[]>([]);
  const loadRun = useRef(0);
  const searchRef = useRef<HTMLInputElement>(null);

  const setModel = model?.filterType === 'set' ? (model as ValuesModel) : null;
  const otherCondition = model && model.filterType !== 'set' ? model : null;

  const doesFilterPass = useCallback((params: DoesFilterPassParams) => modelPasses(model, getValue(params.node)), [model, getValue]);

  /** Plain text of a value: what the search looks for besides the raw value. */
  const plainText = useCallback(
    (value: FilterValue): string => {
      const local = (valuesFilter?.valueMappings || []) as unknown as MappingItemDto[];
      const item = findMappingItem(local, value) ?? findMappingItem(listItems, value);
      if (item) return resolveI18n(String(item.displayValue ?? value), i18next.t.bind(i18next) as any);
      const renderer = typeof colDef?.cellRenderer === 'string' ? colDef.cellRenderer : '';
      if (renderer === 'TenantRenderer') return tenantDisplay(value);
      if (renderer === 'FlagRenderer') {
        const code = countryAlpha2(value);
        return code ? `${countryName(code, i18next.resolvedLanguage || i18next.language || 'en') ?? ''} ${code}` : String(value ?? '');
      }
      const format = colDef?.valueFormatter;
      if (typeof format === 'function') {
        try {
          return String(format({ value, data: { [field]: value }, colDef, column, api, node: null, context } as any) ?? '');
        } catch {
          /* raw below */
        }
      }
      return String(value ?? '');
    },
    [valuesFilter, listItems, colDef, column, api, context, field]
  );

  const load = useCallback(async () => {
    const run = ++loadRun.current;
    setStatus('loading');
    try {
      const items = valuesFilter?.mappingListId ? await loadMappingItems(String(valuesFilter.mappingListId)) : [];
      if (run !== loadRun.current) return;
      setListItems(items);
      const label = (item: MappingLike) => resolveI18n(String(item.displayValue ?? item.sourceValue ?? ''), i18next.t.bind(i18next) as any);
      const mapped = entriesFromMappings(valuesFilter?.valueMappings, items as MappingLike[], label);

      const others: Record<string, any> = { ...(api?.getFilterModel?.() || {}) };
      delete others[column?.getColId?.() ?? field];
      const holdsAll = context?.valuesHoldAll?.() !== false;

      let counted: ValueCount[] | undefined;
      if (holdsAll) {
        const cells: unknown[] = [];
        api?.forEachNode?.((node: IRowNode) => {
          if (!node.data) return;
          if (doesRowPassOtherFilter && !doesRowPassOtherFilter(node)) return;
          cells.push(getValue(node));
        });
        counted = countValues(cells);
      } else if (mapped.length === 0) {
        // No mapping and the tile holds only part of its result: ask the server.
        const remote = await context?.loadDistinctValues?.(field, Object.keys(others).length ? others : null);
        if (run !== loadRun.current) return;
        if (remote?.capped) {
          setEntries([]);
          setStatus('capped');
          return;
        }
        counted = remote?.values;
        if (!remote) {
          // Not askable (named query): the rows held are all the tile knows.
          const cells: unknown[] = [];
          api?.forEachNode?.((node: IRowNode) => {
            if (node.data) cells.push(getValue(node));
          });
          counted = countValues(cells);
        }
      }
      // A mapping column whose tile pages on the server: the entries without counts.
      const values = setModel?.values ?? [];
      const built = buildEntries(mapped, counted, values, value => plainText(value));
      if (mapped.length === 0 && built.length - 1 > VALUES_CAP) {
        setEntries([]);
        setStatus('capped');
        return;
      }
      setEntries(built);
      setSelected(selectedKeys(setModel, built));
      setStatus('ready');
    } catch {
      if (run === loadRun.current) setStatus('failed');
    }
  }, [valuesFilter, api, column, field, context, doesRowPassOtherFilter, getValue, setModel, plainText]);

  const afterGuiAttached = useCallback(() => {
    void load();
    setTimeout(() => searchRef.current?.focus(), 0);
  }, [load]);

  useGridFilter({ doesFilterPass, afterGuiAttached });

  // A model set from outside (chip removed, reset, URL) re-ticks the list.
  const modelKey = JSON.stringify(model ?? null);
  useEffect(() => {
    if (entries) setSelected(selectedKeys(setModel, entries));
    if (model?.filterType === 'text' && model?.type === 'contains') setContainsText(String(model.filter ?? ''));
  }, [modelKey]);

  const emptyLabel = translate('aggrid.valuesFilter.empty', '(Empty)');
  const visible = useMemo(() => (entries || []).filter(entry => matchesSearch(entry, search, emptyLabel)), [entries, search, emptyLabel]);
  const shown = visible.slice(0, MAX_LINES);

  const toggle = (key: string) =>
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const setVisible = (on: boolean) =>
    setSelected(prev => {
      const next = new Set(prev);
      visible.forEach(entry => (on ? next.add(entry.key) : next.delete(entry.key)));
      return next;
    });
  const apply = () => {
    if (status === 'capped' || status === 'failed') {
      const text = containsText.trim();
      onModelChange(text ? { filterType: 'text', type: 'contains', filter: text } : null);
      return;
    }
    if (!entries) return;
    onModelChange(modelFromSelection(entries, selected));
  };
  const clear = () => {
    setSearch('');
    setContainsText('');
    if (entries) setSelected(new Set(entries.map(e => e.key)));
    onModelChange(null);
  };

  const rendererName = typeof colDef?.cellRenderer === 'string' ? colDef.cellRenderer : '';
  const hasListParams = !!(valuesFilter?.mappingListId || valuesFilter?.valueMappings?.length);
  const Renderer = RENDERERS[rendererName] ?? (hasListParams ? ValueMappingRenderer : undefined);
  const drawValue = (entry: ValueEntry): React.ReactNode => {
    if (entry.empty) return <span className="apb-values-filter__empty">{emptyLabel}</span>;
    if (Renderer) {
      return (
        <Renderer
          value={entry.sample}
          valueFormatted={null}
          data={{ [field]: entry.sample }}
          colDef={colDef}
          column={column}
          api={api}
          context={context}
          node={null}
        />
      );
    }
    return <span>{plainText(entry.sample)}</span>;
  };

  const selectedCount = entries ? entries.filter(e => selected.has(e.key)).length : 0;
  const nothingTicked = status === 'ready' && selectedCount === 0;
  const listId = `apb-values-filter-${field}`;

  return (
    <div
      className="apb-values-filter"
      style={styles.root}
      onKeyDown={event => {
        if (event.key === 'Enter' && (event.target as HTMLElement).tagName === 'INPUT' && (event.target as HTMLInputElement).type !== 'checkbox') {
          event.preventDefault();
          if (!nothingTicked) apply();
        }
      }}
    >
      {otherCondition && status !== 'capped' && (
        <div role="status" style={styles.notice}>
          {translate('aggrid.valuesFilter.textCondition', 'Active condition: {{condition}}', { condition: describeCondition(otherCondition) })}
        </div>
      )}
      {status === 'capped' || status === 'failed' ? (
        <>
          <div role="status" style={styles.notice}>
            {status === 'capped'
              ? translate('aggrid.valuesFilter.tooMany', 'More than {{count}} different values - filter by text instead.', { count: VALUES_CAP })
              : translate('aggrid.valuesFilter.failed', 'The values could not be loaded - filter by text instead.')}
          </div>
          <label style={styles.label}>
            {translate('aggrid.valuesFilter.contains', 'Contains')}
            <input
              ref={searchRef}
              type="text"
              value={containsText}
              onChange={e => setContainsText(e.target.value)}
              style={styles.input}
              aria-label={translate('aggrid.valuesFilter.contains', 'Contains')}
            />
          </label>
        </>
      ) : (
        <>
          <input
            ref={searchRef}
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={translate('aggrid.valuesFilter.search', 'Search values')}
            aria-label={translate('aggrid.valuesFilter.search', 'Search values')}
            aria-controls={listId}
            style={styles.input}
          />
          <div style={styles.bar}>
            <button type="button" className="apb-values-filter__link" style={styles.link} onClick={() => setVisible(true)} disabled={status !== 'ready'}>
              {translate('aggrid.valuesFilter.selectAll', 'Select all')}
            </button>
            <button type="button" className="apb-values-filter__link" style={styles.link} onClick={() => setVisible(false)} disabled={status !== 'ready'}>
              {translate('aggrid.valuesFilter.selectNone', 'Select none')}
            </button>
            {status === 'ready' && entries && (
              <span style={styles.meta} aria-live="polite">
                {translate('aggrid.valuesFilter.selected', '{{selected}} of {{total}}', { selected: selectedCount, total: entries.length })}
              </span>
            )}
          </div>
          <div id={listId} role="group" aria-label={translate('aggrid.valuesFilter.list', 'Values')} style={styles.list}>
            {status === 'loading' && (
              <div role="status" style={styles.meta}>
                {translate('aggrid.valuesFilter.loading', 'Loading values…')}
              </div>
            )}
            {status === 'ready' && shown.length === 0 && <div style={styles.meta}>{translate('aggrid.valuesFilter.noMatch', 'No matching values')}</div>}
            {status === 'ready' &&
              shown.map(entry => (
                <label key={entry.key} className="apb-values-filter__item" style={styles.item}>
                  <input
                    type="checkbox"
                    checked={selected.has(entry.key)}
                    onChange={() => toggle(entry.key)}
                    aria-label={entry.empty ? emptyLabel : plainText(entry.sample)}
                  />
                  <span style={styles.value}>{drawValue(entry)}</span>
                  {entry.count !== undefined && <span style={styles.count}>{entry.count.toLocaleString(i18next.resolvedLanguage || undefined)}</span>}
                </label>
              ))}
            {status === 'ready' && visible.length > shown.length && (
              <div style={styles.meta}>
                {translate('aggrid.valuesFilter.moreHidden', '{{count}} more - refine the search', { count: visible.length - shown.length })}
              </div>
            )}
          </div>
        </>
      )}
      <div style={styles.actions}>
        <button type="button" className="apb-values-filter__button" style={styles.secondary} onClick={clear}>
          {translate('aggrid.valuesFilter.clear', 'Reset')}
        </button>
        <button
          type="button"
          className="apb-values-filter__button"
          style={styles.primary}
          onClick={apply}
          disabled={status === 'loading' || status === 'idle' || nothingTicked}
        >
          {translate('aggrid.valuesFilter.apply', 'Apply')}
        </button>
      </div>
    </div>
  );
};

/*
 * Theme variables of the page with AG Grid's own as the fallback, so the
 * popup follows light and dark mode like the grid around it.
 */
const styles: Record<string, React.CSSProperties> = {
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    padding: 10,
    width: 280,
    maxWidth: '90vw',
    color: 'var(--apb-text, var(--ag-foreground-color, inherit))'
  },
  notice: { fontSize: '0.85em', color: 'var(--apb-muted, var(--ag-secondary-foreground-color, inherit))', lineHeight: 1.35 },
  label: { display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.9em' },
  input: {
    width: '100%',
    boxSizing: 'border-box',
    padding: '5px 8px',
    borderRadius: 'var(--apb-radius-sm)',
    border: '1px solid var(--apb-border, var(--ag-border-color, #c0c4cc))',
    background: 'var(--apb-surface, var(--ag-background-color, transparent))',
    color: 'inherit'
  },
  bar: { display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.85em' },
  link: { background: 'none', border: 0, padding: 0, color: 'var(--apb-primary, #2f5ba8)', cursor: 'pointer', textDecoration: 'underline', font: 'inherit' },
  meta: { marginLeft: 'auto', color: 'var(--apb-muted, var(--ag-secondary-foreground-color, inherit))', fontSize: '0.85em' },
  list: {
    display: 'flex',
    flexDirection: 'column',
    maxHeight: 260,
    overflowY: 'auto',
    gap: 2,
    borderTop: '1px solid var(--apb-border, var(--ag-border-color, #e1e3e8))',
    borderBottom: '1px solid var(--apb-border, var(--ag-border-color, #e1e3e8))',
    padding: '4px 0'
  },
  item: { display: 'flex', alignItems: 'center', gap: 8, padding: '3px 2px', cursor: 'pointer', minHeight: 26 },
  value: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  count: { color: 'var(--apb-muted, var(--ag-secondary-foreground-color, inherit))', fontSize: '0.85em', fontVariantNumeric: 'tabular-nums' },
  actions: { display: 'flex', justifyContent: 'flex-end', gap: 8 },
  secondary: {
    padding: '4px 10px',
    borderRadius: 'var(--apb-radius-sm)',
    border: '1px solid var(--apb-border, var(--ag-border-color, #c0c4cc))',
    background: 'transparent',
    color: 'inherit',
    cursor: 'pointer'
  },
  primary: {
    padding: '4px 10px',
    borderRadius: 'var(--apb-radius-sm)',
    border: '1px solid var(--apb-primary, #2f5ba8)',
    background: 'var(--apb-primary, #2f5ba8)',
    color: 'var(--apb-on-primary, #fff)',
    cursor: 'pointer'
  }
};

export default ValuesFilter;
