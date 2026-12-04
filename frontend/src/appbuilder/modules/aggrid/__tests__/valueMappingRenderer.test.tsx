/**
 * Cell rendering of the table: template, multi-value cells, wrapping and the
 * interplay of local mappings with the server-side mapping list.
 *
 * Important: without the new properties the output must be exactly the same
 * as before.
 */
import { render, screen } from '@testing-library/react';
import { ValueMappingRenderer } from '../components/renderers/ValueMappingRenderer';

// In the test the server list is served from a fixed catalogue (no backend
// needed). vi.hoisted, because the catalogue already exists when the hoisted
// vi.mock factory runs - a normal constant would still be undefined there.
const listCatalog = vi.hoisted(() => ({
  '1': [
    { sourceValue: '250', displayValue: 'FR', textValue: 'France', customRenderer: 'flag' },
    { sourceValue: '840', displayValue: 'US', textValue: 'United States', customRenderer: 'flag' }
  ],
  '2': [
    { sourceValue: '978', displayValue: 'EUR', textValue: 'Euro' }
  ],
  '3': [
    { sourceValue: '5999', displayValue: 'Miscellaneous And Specialty Retail Shops' }
  ]
} as Record<string, any[]>));

// vi.mock instead of jest.mock: only vi.mock is hoisted above the imports. With jest.mock the real cache
// stayed active and returned nothing without a backend.
vi.mock('../../../services/mappingListCache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../services/mappingListCache')>()),
  useMappingItems: (id: string) => listCatalog[id] || []
}));

const renderCell = (value: any, userProvidedParams: Record<string, any>) =>
  render(
    <ValueMappingRenderer
      {...({
        value,
        colDef: { field: 'test', userProvidedParams }
      } as any)}
    />
  );

describe('ValueMappingRenderer - unchanged behaviour without the new properties', () => {
  test('a country shows flag, name and alpha-2 (no emoji, Windows draws them as letters)', () => {
    const { container } = renderCell('250', { mappingListId: '1' });
    expect(container.textContent).toBe('FranceFR');
    expect(container.querySelector('img.apb-country-flag')).toBeTruthy();
  });

  test('currency still shows the code only', () => {
    const { container } = renderCell('978', { mappingListId: '2' });
    expect(container.textContent).toBe('EUR');
  });

  test('Category code still shows the text only', () => {
    const { container } = renderCell('5999', { mappingListId: '3' });
    expect(container.textContent).toBe('Miscellaneous And Specialty Retail Shops');
  });

  test('an unmapped value stays the raw value', () => {
    const { container } = renderCell('999', { mappingListId: '2' });
    expect(container.textContent).toBe('999');
  });

  test('an empty value stays the placeholder', () => {
    const { container } = renderCell(null, { mappingListId: '2' });
    expect(container.textContent).toBe('-');
  });
});

describe('displayFormat', () => {
  test('country as in the original: flag, name, numeric code, alpha-2', () => {
    const { container } = renderCell('250', {
      mappingListId: '1',
      displayFormat: '${textValue} (${sourceValue}, ${displayValue})'
    });
    expect(container.textContent).toBe('France (250, FR)');
    expect(container.querySelector('img.apb-country-flag')).toBeTruthy();
  });

  test('currency as in the original: code, name, numeric code', () => {
    const { container } = renderCell('978', {
      mappingListId: '2',
      displayFormat: '${displayValue} | ${textValue} (${sourceValue})'
    });
    expect(container.textContent).toBe('EUR | Euro (978)');
  });

  test('Category code as before: number and text', () => {
    const { container } = renderCell('5999', {
      mappingListId: '3',
      displayFormat: '${sourceValue} | ${displayValue}'
    });
    expect(container.textContent).toBe('5999 | Miscellaneous And Specialty Retail Shops');
  });

  test('applies to locally embedded mappings too', () => {
    const { container } = renderCell('1', {
      valueMappings: [{ sourceValue: '1', displayValue: 'Blocklist', textValue: 'Blocklist entry' }],
      displayFormat: '${sourceValue} | ${textValue}'
    });
    expect(container.textContent).toBe('1 | Blocklist entry');
  });

  test('without a mapping the raw value stays (no half-empty template)', () => {
    const { container } = renderCell('1001', {
      mappingListId: '3',
      displayFormat: '${sourceValue} | ${displayValue}'
    });
    expect(container.textContent).toBe('1001');
  });

  test('without any mapping list the template applies to the raw value', () => {
    const { container } = renderCell('1001', { displayFormat: 'ID ${sourceValue}' });
    expect(container.textContent).toBe('ID 1001');
  });
});

describe('multiValueSeparator', () => {
  test('notes appear as separate entries', () => {
    const { container } = renderCell('Rule A: strict check | Many IPs for account | New customer', {
      multiValueSeparator: ' | '
    });
    const entries = container.querySelectorAll('.aggrid-multi-value > div');
    expect(entries).toHaveLength(3);
    expect(Array.from(entries).map((entry) => entry.textContent)).toEqual([
      'Rule A: strict check',
      'Many IPs for account',
      'New customer'
    ]);
  });

  test('every entry is mapped and formatted on its own', () => {
    const { container } = renderCell('978|978', {
      mappingListId: '2',
      multiValueSeparator: '|',
      displayFormat: '${displayValue} (${sourceValue})'
    });
    const entries = container.querySelectorAll('.aggrid-multi-value > div');
    expect(Array.from(entries).map((entry) => entry.textContent)).toEqual([
      'EUR (978)',
      'EUR (978)'
    ]);
  });

  test('without a separator it stays a single line', () => {
    const { container } = renderCell('a | b', {});
    expect(container.querySelectorAll('.aggrid-multi-value')).toHaveLength(0);
    expect(container.textContent).toBe('a | b');
  });
});

describe('wrapText', () => {
  test('sets wrapping inside the cell', () => {
    renderCell('a very long cell value', { wrapText: true });
    expect(screen.getByText('a very long cell value')).toHaveStyle({ whiteSpace: 'normal' });
  });

  test('without wrapText no forced wrapping', () => {
    renderCell('a very long cell value', {});
    expect(screen.getByText('a very long cell value')).not.toHaveStyle({ whiteSpace: 'normal' });
  });
});

describe('mappingListId together with local mappings', () => {
  test('a local entry wins', () => {
    const { container } = renderCell('250', {
      mappingListId: '1',
      valueMappings: [{ sourceValue: '250', displayValue: 'Domestic' }]
    });
    expect(container.textContent).toBe('Domestic');
  });

  test('a value not covered locally falls back to the list (silently dropped before)', () => {
    const { container } = renderCell('840', {
      mappingListId: '1',
      valueMappings: [{ sourceValue: '250', displayValue: 'Domestic' }]
    });
    expect(container.textContent).toBe('United StatesUS');
  });
});
