import { renderHook } from '@testing-library/react';
import { useTableColumns } from '../hooks/useTableColumns';

const locale = vi.hoisted(() => ({ language: 'en' }));
const query = vi.hoisted(() => vi.fn());
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: locale.language } }) }));
vi.mock('../../../utils/usePagePresentation', () => ({ usePagePresentation: () => ({ formatProfiles: {} }) }));
vi.mock('../../../store', () => ({ useAppBuilderStore: { getState: () => ({ pageQueries: {}, runPageQuery: query }) } }));
afterEach(() => { locale.language = 'en'; vi.clearAllMocks(); });

const setup = () => {
  const configs: any = { label: { title: 'Label', width: '120' }, amount: { title: 'Amount', dataType: 'number' } };
  const current = [{ colId: 'amount', width: 290, flex: null, hide: false, pinned: null, sort: 'desc', sortIndex: 0 },
    { colId: 'label', width: 247, flex: null, hide: true, pinned: 'left', sort: null, sortIndex: null }];
  const params: any = { component: { id: 'locale', properties: {} }, editMode: false, columns: ['label', 'amount'],
    setColumns: vi.fn(), setColumnDefs: vi.fn(), columnDataTypes: {}, currentLayout: null,
    getColumnConfigs: () => configs, getActionSettings: () => ({}), setError: vi.fn(), getCurrentColumnState: () => current };
  const result = renderHook(() => useTableColumns(params));
  return { ...result, params, configs, current, definitions: () => params.setColumnDefs.mock.calls.at(-1)[0] };
};

it('EN→DE→EN presentation refresh preserves live personal column state and does not query', () => {
  const { rerender, definitions, current } = setup();
  for (const language of ['de', 'en']) {
    locale.language = language; rerender();
    const next = definitions();
    expect(next.map((c: any) => c.field)).toEqual(['amount', 'label']);
    for (const [index, { colId, ...state }] of current.entries()) {
      expect(next[index]).toMatchObject({ field: colId, ...state });
    }
  }
  expect(query).not.toHaveBeenCalled();
});

it('a simultaneous Builder configuration change still applies the actual configuration', () => {
  const { rerender, definitions, configs, params } = setup();
  configs.label.width = '180'; configs.label.hidden = false;
  params.component = { ...params.component, properties: { columnConfigs: JSON.stringify(configs) } };
  locale.language = 'de'; rerender();
  const next = definitions().find((c: any) => c.field === 'label');
  expect(next).toMatchObject({ width: 180, hide: false });
});
