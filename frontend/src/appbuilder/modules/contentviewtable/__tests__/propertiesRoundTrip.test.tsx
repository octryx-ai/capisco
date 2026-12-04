import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { ContentViewTableProperties } from '../properties/ContentViewTableProperties';
import { RowConfigurationModal } from '../properties/modals/RowConfigurationModal';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options: any = {}) => String(options.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_m, name) => String(options[name] ?? ''))
  })
}));
vi.mock('../../../hooks/usePageData', () => ({ usePageQueryNames: () => ['detail'] }));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({}) }));
vi.mock('../../../utils/usePagePresentation', () => ({ usePagePresentation: () => ({ formatProfiles: {} }) }));

// Stored rows carry keys this editor does not know; they must survive every edit.
const storedRows = [
  {
    id: 'r1',
    label: 'Amount',
    legacyHint: 'keep me',
    formatting: { bold: true },
    variables: [
      { id: 'v1', name: 'amount', valueType: 'number', reference: { list: 7 } },
      { id: 'v2', name: 'currency', valueType: 'text' }
    ]
  },
  { id: 'r2', label: 'Country', variables: [{ id: 'v3', name: 'country', valueType: 'flag' }], formatting: {}, column: 1 }
];

describe('content-view table properties round trip', () => {
  it('reorders rows in the panel without touching their contents or the other properties', () => {
    const update = vi.fn();
    const component: any = {
      id: 'cvt',
      type: 'contentviewtable',
      content: 'Details',
      properties: { rows: JSON.stringify(storedRows), style: JSON.stringify({ tableTitle: 'Detail', columns: 2 }), retained: 'yes' }
    };
    render(<ContentViewTableProperties component={component} containerId="c" onUpdateComponent={update} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Move down' })[0]);
    const written = update.mock.calls[0][2].properties;
    expect(written.retained).toBe('yes');
    expect(written.style).toBe(component.properties.style);
    expect(JSON.parse(written.rows)).toEqual([storedRows[1], storedRows[0]]);
  });

  it('writes the style keys as before when a look setting changes', () => {
    const update = vi.fn();
    const component: any = {
      id: 'cvt',
      type: 'contentviewtable',
      content: 'Details',
      properties: { rows: '[]', style: JSON.stringify({ tableTitle: 'Detail', custom: 1 }) }
    };
    render(<ContentViewTableProperties component={component} containerId="c" onUpdateComponent={update} />);
    fireEvent.change(screen.getByLabelText('Minimum row height'), { target: { value: '24' } });
    const style = JSON.parse(update.mock.calls[0][2].properties.style);
    expect(style).toMatchObject({ tableTitle: 'Detail', custom: 1, minRowHeight: '24px', headerBackgroundColor: '#f9fafb' });
    fireEvent.click(screen.getByLabelText('Use shared detail-table style (local style overrides remain)'));
    expect(update.mock.calls[1][2].properties.styleProfile).toBe('theme');
  });

  it('edits a row as a draft and saves it with unknown keys and variable order intact', () => {
    const onUpdateRow = vi.fn();
    render(
      <RowConfigurationModal
        row={storedRows[0] as any}
        columnCount={2}
        availableVariables={['amount', 'created_date']}
        onClose={() => {}}
        onUpdateRow={onUpdateRow}
      />
    );
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Label'), { target: { value: 'Total amount' } });
    // Move the second variable up, then pick a field from the list: the type follows the name.
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Move Up' })[1]);
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Choose from the record fields' })[0]);
    fireEvent.click(within(dialog).getByRole('button', { name: 'created_date' }));
    expect(onUpdateRow).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    const saved = onUpdateRow.mock.calls[0][0];
    expect(saved.legacyHint).toBe('keep me');
    expect(saved.label).toBe('Total amount');
    expect(saved.formatting).toEqual({ bold: true });
    expect(saved.variables.map((v: any) => v.id)).toEqual(['v2', 'v1']);
    expect(saved.variables[0]).toEqual({ id: 'v2', name: 'created_date', valueType: 'datetime' });
    expect(saved.variables[1]).toEqual(storedRows[0].variables[0]);
  });

  it('keeps the stored icon when it is cleared to nothing (key removed, as "Remove icon" did)', () => {
    const onUpdateRow = vi.fn();
    render(<RowConfigurationModal row={{ ...storedRows[1], icon: 'Globe' } as any} availableVariables={[]} onClose={() => {}} onUpdateRow={onUpdateRow} />);
    fireEvent.change(screen.getByLabelText('Icon'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onUpdateRow.mock.calls[0][0].icon).toBeUndefined();
    expect(onUpdateRow.mock.calls[0][0].column).toBe(1);
  });
});
