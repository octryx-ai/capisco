import { act, renderHook } from '@testing-library/react';
import { AG_GRID_LOCALE_FR } from '@ag-grid-community/locale';
import { agGridLanguage, getAgGridLocaleText } from '../shared/agGridLocale';
import { useGridLocale } from '../hooks/useGridLocale';
import { initI18next } from '../../../../__tests__/support/translateMock';
import { FRENCH_TEXTS } from './frenchTexts';

// French comes from the translation rows; these are the ones the checks below rely on.
beforeAll(async () => { await initI18next('fr', FRENCH_TEXTS); });

afterEach(() => vi.useRealTimers());

it('covers every official 34.2 French locale key, including input hints and accessible filter labels', () => {
  const locale = getAgGridLocaleText('fr-CA')!;
  expect(Object.keys(locale).sort()).toEqual(Object.keys(AG_GRID_LOCALE_FR).sort());
  for (const key of ['inRangeStart', 'inRangeEnd', 'dateFormatOoo', 'ariaFilterInput', 'ariaFilterFromValue',
    'ariaFilterToValue', 'ariaFilterMenuOpen', 'textFilter', 'numberFilter', 'dateFilter', 'empty']) {
    expect(locale[key]).toBe(AG_GRID_LOCALE_FR[key as keyof typeof AG_GRID_LOCALE_FR]);
  }
  expect(locale.contains).toBe('Contient');
  expect(getAgGridLocaleText('FR_be', true)?.of).toBe('sur au moins');
  expect(getAgGridLocaleText('en-US', true)).toEqual({ of: 'of at least' });
  expect(getAgGridLocaleText('en')).toBeUndefined();
});

it('normalizes regional language variants without unnecessary remounts', () => {
  expect(agGridLanguage('fr-CA')).toBe('fr');
  expect(agGridLanguage('FR_fr')).toBe('fr');
  expect(agGridLanguage('den')).toBe('en');
  const grid = { current: null };
  const { result, rerender } = renderHook(({ language }) => useGridLocale(language, grid), { initialProps: { language: 'fr' } });
  rerender({ language: 'fr-CA' });
  expect(result.current.key).toBe(0);
});

const saved = () => ({
  version: '34.2.0',
  filter: { filterModel: { label: { filterType: 'text', operator: 'AND', conditions: [
    { filterType: 'text', type: 'contains', filter: 'SYNTHETIC' }, { filterType: 'text', type: 'notContains', filter: 'other' }
  ] } } },
  sort: { sortModel: [{ colId: 'amount', sort: 'desc' }] },
  columnSizing: { columnSizingModel: [{ colId: 'label', width: 247 }] },
  columnVisibility: { hiddenColIds: ['context'] }, columnOrder: { orderedColIds: ['amount', 'label', 'context'] },
  columnPinning: { leftColIds: ['label'], rightColIds: [] }, rowSelection: ['1'],
  pagination: { page: 2, pageSize: 20 }, scroll: { top: 72, left: 30 }
});
const api = (state = saved(), count = 1): any => ({ getState: vi.fn(() => state), isDestroyed: vi.fn(() => false),
  getDisplayedRowCount: () => count, getColumnState: () => [{ colId: 'label', width: 247, flex: null, sort: 'asc', hide: false }] });

it('snapshots complete public state before EN→DE, suppresses reinitialization events and restores the same data in DE→EN', () => {
  vi.useFakeTimers();
  const original = saved(), oldApi = api(original), grid = { current: { api: oldApi } };
  const { result, rerender } = renderHook(({ language }) => useGridLocale(language, grid), { initialProps: { language: 'en' } });
  act(() => { expect(result.current.onReady(oldApi, vi.fn())).toBe(false); });
  rerender({ language: 'fr' });
  expect(result.current.key).toBe(1);
  expect(result.current.initialState).toEqual(original);
  expect(result.current.initialState).not.toBe(original);
  expect(result.current.savedColumns.current).toEqual(oldApi.getColumnState());
  expect(result.current.ignoreEvent(oldApi)).toBe(true);
  const nextApi = api(result.current.initialState as any), restored = vi.fn();
  grid.current.api = nextApi;
  act(() => { expect(result.current.onReady(nextApi, restored)).toBe(true); });
  expect(result.current.ignoreEvent(nextApi)).toBe(true);
  act(() => { result.current.onDataRendered(nextApi, restored); vi.runAllTimers(); });
  expect(restored).toHaveBeenCalledOnce();
  expect(result.current.ignoreEvent(nextApi)).toBe(false);
  expect(result.current.ignoreEvent(oldApi)).toBe(true);
  expect(result.current.readyRevision).toBe(1);
  rerender({ language: 'en' });
  expect(result.current.key).toBe(2);
  expect(result.current.initialState).toEqual(original);
  expect(original).toEqual(saved());
});

it('finishes restoration when filters leave zero displayed rows and firstDataRendered never fires', () => {
  vi.useFakeTimers();
  const oldApi = api(), grid = { current: { api: oldApi } }, restored = vi.fn();
  const { result, rerender } = renderHook(({ language }) => useGridLocale(language, grid), { initialProps: { language: 'en' } });
  rerender({ language: 'fr' });
  const emptyApi = api(saved(), 0); grid.current.api = emptyApi;
  act(() => { result.current.onReady(emptyApi, restored); vi.runAllTimers(); });
  expect(restored).toHaveBeenCalledOnce();
  expect(result.current.ignoreEvent(emptyApi)).toBe(false);
});

it('rapid switches retain the original snapshot and ignore stale ready/completion callbacks', () => {
  vi.useFakeTimers();
  const oldApi = api(), grid = { current: { api: oldApi } }, restored = vi.fn();
  const { result, rerender } = renderHook(({ language }) => useGridLocale(language, grid), { initialProps: { language: 'en' } });
  rerender({ language: 'fr' });
  const staleReady = result.current.onReady, intermediate = api({} as any);
  grid.current.api = intermediate;
  act(() => { staleReady(intermediate, restored); result.current.onDataRendered(intermediate, restored); });
  rerender({ language: 'en' });
  expect(result.current.initialState).toEqual(saved());
  act(() => { staleReady(intermediate, restored); vi.runAllTimers(); });
  expect(restored).not.toHaveBeenCalled();
  expect(result.current.restoring.current).toBe(true);
  const finalApi = api(); grid.current.api = finalApi;
  act(() => { result.current.onReady(finalApi, restored); result.current.onDataRendered(finalApi, restored); vi.runAllTimers(); });
  expect(restored).toHaveBeenCalledOnce();
  expect(result.current.restoring.current).toBe(false);
});

it('cancels pending completion after unmount', () => {
  vi.useFakeTimers();
  const grid = { current: { api: api() } }, restored = vi.fn();
  const { result, rerender, unmount } = renderHook(({ language }) => useGridLocale(language, grid), { initialProps: { language: 'en' } });
  rerender({ language: 'fr' });
  grid.current.api = api();
  act(() => { result.current.onReady(grid.current.api, restored); result.current.onDataRendered(grid.current.api, restored); });
  unmount(); act(() => vi.runAllTimers());
  expect(restored).not.toHaveBeenCalled();
});
