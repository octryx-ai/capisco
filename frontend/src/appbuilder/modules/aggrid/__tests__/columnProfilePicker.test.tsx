import React, { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { ColumnsSection } from '../properties/sections/ColumnsSection';
import { inheritFormat } from '../../../utils/formatProfiles';

const fixture = vi.hoisted(() => ({ getBackendUrl: () => '', getApiHeaders: () => ({}), updated: vi.fn() }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o?: any) => o?.defaultValue || key, i18n: { language: 'en' } }) }));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => fixture }));
vi.mock('../../../services/MappingListService', () => ({ default: { getAllMappingLists: async () => [] }, setAuthContext: () => {} }));
vi.mock('../../../utils/usePagePresentation', () => ({
  usePagePresentation: () => ({ formatProfiles: { integer: { label: '#', format: 'number', decimals: 0, align: 'right' } } })
}));
afterEach(cleanup);

test('a standard numeric column can select a shared profile without a mapping renderer or losing its business label', async () => {
  function Editor() {
    const [component, setComponent] = useState<any>({
      id: 'grid',
      type: 'aggrid',
      properties: {
        query: 'SELECT priority FROM tickets',
        columnConfigs: JSON.stringify({ priority: { field: 'priority', title: 'Priority', format: 'string', decimals: 4, hidden: false } })
      }
    });
    return (
      <ColumnsSection
        component={component}
        containerId="canvas"
        columns={['priority']}
        columnDataTypes={{ priority: 'number' }}
        activeColumnConfig="priority"
        setActiveColumnConfig={() => {}}
        isLoadingColumns={false}
        columnError={null}
        fetchColumns={async () => {}}
        onUpdateComponent={(_id, _parent, updates) => {
          fixture.updated(updates);
          setComponent({ ...component, ...updates });
        }}
      />
    );
  }
  render(<Editor />);
  fireEvent.change(screen.getByRole('combobox', { name: 'Shared field format' }), { target: { value: 'integer' } });
  await waitFor(() => expect(fixture.updated).toHaveBeenCalled());
  const props = fixture.updated.mock.calls.at(-1)![0].properties;
  const column = JSON.parse(props.columnConfigs).priority;
  expect(props.query).toBe('SELECT priority FROM tickets');
  expect(column).toMatchObject({ field: 'priority', title: 'Priority', formatProfileId: 'integer', hidden: false });
  expect(column.useCustomRenderer).toBeUndefined();
  expect(inheritFormat(column, { integer: { format: 'number', decimals: 0, align: 'right' } })).toMatchObject({
    format: 'number',
    decimals: 0,
    align: 'right',
    title: 'Priority'
  });
  expect(screen.getByRole('combobox', { name: 'Shared field format' })).toHaveValue('integer');
});
