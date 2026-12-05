/**
 * One-line summaries for the collapsed sections of the grid panel - what an
 * author needs to see without opening the card ("16 columns · 3 hidden ·
 * 1 pinned"). Pure functions of the stored properties, so they are tested
 * directly and never trigger a load.
 */
import { dataSourceSummary } from '../../../components/props/data/dataSourceSummary';
import { GRID_THEME_OPTIONS, resolveGridThemeName } from '../shared/gridTheme';
import { readCountMode, readServerMode, ServerMode, CountMode } from '../utils/serverMode';
import type { ColumnConfig } from '../shared/types';
import type { TFunc } from '../../../../utils/translateFunction';

type Props = Record<string, any>;

const parse = <V>(raw: unknown, fallback: V): V => {
  if (raw === undefined || raw === null || raw === '') return fallback;
  if (typeof raw !== 'string') return raw as V;
  try { return JSON.parse(raw) as V; } catch { return fallback; }
};
const listOf = (raw: unknown): any[] => { const value = parse<unknown>(raw, []); return Array.isArray(value) ? value : []; };
const objectOf = (raw: unknown): Record<string, any> => {
  const value = parse<unknown>(raw, {});
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, any> : {};
};
const join = (parts: Array<string | false | undefined | null>) => parts.filter(Boolean).join(' · ');
/** "1 column" / "16 columns": an own key for one, so both languages read naturally. `key` is below props.aggrid. */
export const counted = (t: TFunc, key: string, n: number, one: string, other: string) =>
  t(`props.aggrid.${n === 1 ? `${key}One` : key}`, { defaultValue: n === 1 ? one : other, n });

/** Page query / dataset / own SQL, plus the link columns. */
export function generalSummary(component: { dataset?: unknown; properties?: Props }, t: TFunc, datasets: Array<{ id: unknown; name?: string }> = []): string {
  const props = component.properties || {};
  const datasetName = datasets.find(ds => String(ds.id) === String(component.dataset ?? ''))?.name;
  // The dataset's name reads better than its id; the shared summary knows only the id.
  const source = !props.queryName && datasetName
    ? join([datasetName, String(props.query || '').trim() && t('props.panel.summaryOwnSql', { defaultValue: 'own SQL' }),
      props.dataLimit && t('props.panel.summaryRows', { defaultValue: '{{count}} rows', count: props.dataLimit })])
    : dataSourceSummary(component as any, t);
  const links = Object.keys(objectOf(props.linkColumns)).length;
  return join([source, links > 0 && counted(t, 'summaryLinks', links, '1 link column', '{{n}} link columns')]);
}

/** "Alpine · rows 40 px · multi select". */
export function gridOptionsSummary(props: Props = {}, t: TFunc): string {
  const theme = GRID_THEME_OPTIONS.find(option => option.value === resolveGridThemeName(props.theme));
  const themeName = theme ? theme.en.replace(/\s*\(.*\)$/, '') : '';
  const selection = props.enableRowSelection === 'false'
    ? t('props.aggrid.summaryNoSelection', { defaultValue: 'no selection' })
    : (props.rowSelectionMode || 'multiple') === 'single'
      ? t('props.aggrid.summarySingle', { defaultValue: 'single select' })
      : t('props.aggrid.summaryMulti', { defaultValue: 'multi select' });
  return join([themeName, t('props.aggrid.summaryRowHeight', { defaultValue: 'rows {{n}} px', n: props.rowHeight || '40' }), selection]);
}

/** "Row selector · checkbox · 2 row actions" or "None". */
export function actionColumnsSummary(props: Props = {}, t: TFunc): string {
  const actions = listOf(props.rowActions).length;
  return join([
    props.showRowSelector === 'true' && t('props.aggrid.summaryRowSelector', { defaultValue: 'Row selector' }),
    props.showCheckbox === 'true' && t('props.aggrid.summaryCheckbox', { defaultValue: 'checkbox' }),
    actions > 0 && counted(t, 'summaryRowActions', actions, '1 row action', '{{n}} row actions')
  ]) || t('props.panel.none', { defaultValue: 'None' });
}

/** "16 columns · 3 hidden · 1 pinned"; the hidden/pinned parts only when there are any. */
export function columnsSummary(columns: string[], configs: Record<string, Partial<ColumnConfig>>, t: TFunc, loading = false): string {
  if (loading) return t('props.common.loading', { defaultValue: 'Loading...' });
  if (!columns.length) return t('props.aggrid.summaryNoColumns', { defaultValue: 'No columns' });
  const hidden = columns.filter(column => configs[column]?.hidden === true).length;
  const pinned = columns.filter(column => configs[column]?.sticky === true).length;
  return join([
    counted(t, 'summaryColumns', columns.length, '1 column', '{{n}} columns'),
    hidden > 0 && t('props.aggrid.summaryHidden', { defaultValue: '{{n}} hidden', n: hidden }),
    pinned > 0 && t('props.aggrid.summaryPinned', { defaultValue: '{{n}} pinned', n: pinned })
  ]);
}

/** "3 filters · 1 required · 2 defaults" or "None". */
export function filtersSummary(props: Props = {}, t: TFunc): string {
  const filters = listOf(props.filters);
  const required = filters.filter(filter => filter?.required === true).length;
  const defaults = listOf(props.defaultSystemFilters).length;
  return join([
    filters.length > 0 && counted(t, 'summaryFilters', filters.length, '1 filter', '{{n}} filters'),
    required > 0 && t('props.aggrid.summaryRequired', { defaultValue: '{{n}} required', n: required }),
    defaults > 0 && counted(t, 'summaryDefaults', defaults, '1 default', '{{n}} defaults'),
    props.showFilterPanel === 'true' && t('props.aggrid.summaryPanel', { defaultValue: 'panel shown' })
  ]) || t('props.panel.none', { defaultValue: 'None' });
}

/** "Server: automatic · 10 per page" / "Browser · no pager". */
export function paginationSummary(props: Props = {}, t: TFunc): string {
  const mode = readServerMode(props.serverPagination);
  const where = mode === ServerMode.ALWAYS ? t('props.aggrid.summaryServerAlways', { defaultValue: 'Server' })
    : mode === ServerMode.NEVER ? t('props.aggrid.summaryBrowser', { defaultValue: 'Browser' })
      : t('props.aggrid.summaryServerAuto', { defaultValue: 'Server: automatic' });
  const pager = props.pagination === 'true' || props.pagination === undefined;
  return join([
    where,
    pager ? t('props.aggrid.summaryPerPage', { defaultValue: '{{n}} per page', n: props.pageSize || '10' })
      : t('props.aggrid.summaryNoPager', { defaultValue: 'no pager' }),
    mode !== ServerMode.NEVER && readCountMode(props.countMode) === CountMode.EXACT && t('props.aggrid.summaryExactCount', { defaultValue: 'exact total' })
  ]);
}

/** "2 buttons · compact" or "Off". */
export function actionBarSummary(props: Props = {}, t: TFunc): string {
  if (props.showActionBar !== 'true') return t('props.aggrid.summaryOff', { defaultValue: 'Off' });
  const buttons = listOf(props.actionButtons).length;
  return join([
    buttons > 0 ? counted(t, 'summaryButtons', buttons, '1 button', '{{n}} buttons')
      : t('props.aggrid.summaryNoButtons', { defaultValue: 'no buttons' }),
    props.compactActions === 'true' && t('props.aggrid.summaryCompact', { defaultValue: 'collapsed' })
  ]);
}
