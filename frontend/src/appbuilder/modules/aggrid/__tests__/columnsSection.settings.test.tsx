/**
 * The new display properties have to be settable through the settings UI -
 * not only via JSON. So what is tested is the path
 * "touch the control -> columnConfigs contains the property".
 */
import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';

// vi.mock instead of jest.mock: only vi.mock is hoisted above the imports.
// With jest.mock the settings surface ran against the real AuthContext and
// died on mount without a provider.
vi.mock('../../../services/MappingListService', () => ({
  __esModule: true,
  default: {
    getAllMappingLists: vi.fn().mockResolvedValue([{ id: 1, name: 'CountryCode', items: [] }]),
    getMappingListById: vi.fn().mockResolvedValue({ id: 1, name: 'CountryCode', items: [] })
  },
  setAuthContext: vi.fn()
}));

// The real AuthContext deliberately keeps its functions stable (useMemo +
// useCallback). If the replacement returns new functions on every call, the
// load effect's dependencies change on every render and the component
// renders endlessly.
const auth = vi.hoisted(() => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }));

vi.mock('../../../../context/AuthContext', () => ({
  useAuth: () => auth
}));

import { ColumnsSection } from '../properties/sections/ColumnsSection';

// The mapping lists arrive asynchronously; without act() every test would be
// a race with the loading (and React reports the state change as a warning).
const renderSection = async (columnConfigs: Record<string, any> = {}) => {
  const onUpdateComponent = vi.fn();
  const component = {
    id: 'grid',
    properties: { columnConfigs: JSON.stringify(columnConfigs) }
  };

  await act(async () => {
    render(
      <ColumnsSection
        component={component}
        containerId="container"
        onUpdateComponent={onUpdateComponent}
        fetchColumns={vi.fn()}
        isLoadingColumns={false}
        columnError={null}
        columns={['category']}
        columnDataTypes={{ category: 'string' }}
        activeColumnConfig="category"
        setActiveColumnConfig={vi.fn()}
      />
    );
  });

  const lastConfigFor = (field: string) => {
    const calls = onUpdateComponent.mock.calls;
    const last = calls[calls.length - 1];
    return JSON.parse(last[2].properties.columnConfigs)[field];
  };

  return { onUpdateComponent, lastConfigFor };
};

describe('column settings: the new display properties', () => {
  test('currency precision and both currency sources are visually configurable', async () => {
    const { lastConfigFor } = await renderSection({ category: { field: 'category', format: 'number', numberPrecision: 'currency' } });
    fireEvent.change(screen.getByLabelText('Currency field (ISO code)'), { target: { value: 'iso_code' } });
    expect(lastConfigFor('category').currencyField).toBe('iso_code');
    fireEvent.change(screen.getByRole('textbox', { name: 'Static currency code (without field)' }), { target: { value: 'kwd' } });
    expect(lastConfigFor('category').currencyCode).toBe('KWD');
    fireEvent.change(screen.getByRole('combobox', { name: 'Decimal precision' }), { target: { value: 'fixed' } });
    expect(lastConfigFor('category').numberPrecision).toBe('fixed');
  });
  test('displayFormat can be typed in', async () => {
    const { lastConfigFor } = await renderSection();
    fireEvent.change(screen.getByLabelText('Display format'), {
      target: { value: '${sourceValue} | ${displayValue}' }
    });
    expect(lastConfigFor('category').displayFormat).toBe('${sourceValue} | ${displayValue}');
  });

  test('displayFormat can be set from the template button', async () => {
    const { lastConfigFor } = await renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Country' }));
    expect(lastConfigFor('category').displayFormat).toBe('${textValue} (${sourceValue}, ${displayValue})');
  });

  test('multiValueSeparator can be entered', async () => {
    const { lastConfigFor } = await renderSection();
    fireEvent.change(screen.getByLabelText('Multi-value separator'), {
      target: { value: ' | ' }
    });
    expect(lastConfigFor('category').multiValueSeparator).toBe(' | ');
  });

  test('wrapText can be ticked', async () => {
    const { lastConfigFor } = await renderSection();
    fireEvent.click(screen.getByLabelText('Wrap text (automatic row height)'));
    expect(lastConfigFor('category').wrapText).toBe(true);
  });

  test('the colour ramp bounds are configurable', async () => {
    const { lastConfigFor } = await renderSection({ category: { field: 'category', useCustomRenderer: 'colorScale' } });
    fireEvent.change(screen.getByPlaceholderText('Upper bound'), { target: { value: '999' } });
    expect(lastConfigFor('category').colorScaleMax).toBe('999');
  });

  test('a mapping list can be chosen next to local mappings', async () => {
    const { lastConfigFor } = await renderSection({ category: { field: 'category', useCustomRenderer: 'mapping' } });
    // The option only exists once the list has loaded - before that the
    // browser (and jsdom) silently selects the empty value.
    const selection = screen.getByLabelText('Mapping list (optional)');
    expect(screen.getByRole('option', { name: /CountryCode/ })).toBeInTheDocument();

    fireEvent.change(selection, { target: { value: '1' } });
    const config = lastConfigFor('category');
    expect(config.mappingListId).toBe('1');
    expect(config.useCustomRenderer).toBe('mapping');
  });

  test('left untouched, the configuration stays empty', async () => {
    const { onUpdateComponent } = await renderSection();
    expect(onUpdateComponent).not.toHaveBeenCalled();
  });
});

test('SQL null ordering persists through the structured editor and JSON reload without changing other fields',async()=>{
 const {lastConfigFor}=await renderSection({category:{field:'category',width:'180',sortable:true}});
 const input=screen.getByRole('combobox',{name:'Null ordering in server SQL'});
 expect(input).toHaveValue('grid');
 fireEvent.change(input,{target:{value:'database'}});
 const saved=JSON.parse(JSON.stringify(lastConfigFor('category')));
 expect(saved).toMatchObject({field:'category',width:'180',sortable:true,sortNulls:'database'});
 const {cleanup}=await import('@testing-library/react');cleanup();
 const reloaded=await renderSection({category:saved});
 expect(screen.getByRole('combobox',{name:'Null ordering in server SQL'})).toHaveValue('database');
 fireEvent.change(screen.getByRole('combobox',{name:'Null ordering in server SQL'}),{target:{value:'grid'}});
 expect(reloaded.lastConfigFor('category')).not.toHaveProperty('sortNulls');
});
