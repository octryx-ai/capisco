import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ColumnsSection } from '../properties/sections/ColumnsSection';
const auth = vi.hoisted(() => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../../services/MappingListService', () => ({ default: { getAllMappingLists: vi.fn().mockResolvedValue([]) }, setAuthContext: vi.fn() }));
vi.mock('../../../utils/usePagePresentation', () => ({
  usePagePresentation: () => ({ formatProfiles: { created: { format: 'timestamp', dateFormat: 'dd.MM.yyyy HH:mm', timeZone: 'Europe/Paris' } } })
}));
it('shows inherited timestamp controls and saves explicit local zone/legacy overrides without copying profile defaults', async () => {
  const change = vi.fn();
  const local = { at: { field: 'at', formatProfileId: 'created', future: 'preserve' } };
  const component = { id: 'fixture', properties: { columnConfigs: JSON.stringify(local) } };
  await act(async () => {
    render(
      <ColumnsSection
        component={component}
        containerId="fixture"
        onUpdateComponent={change}
        fetchColumns={vi.fn()}
        isLoadingColumns={false}
        columnError={null}
        columns={['at']}
        columnDataTypes={{ at: 'timestamp' }}
        activeColumnConfig="at"
        setActiveColumnConfig={vi.fn()}
      />
    );
  });
  const input = screen.getByLabelText('Display time zone');
  expect(input).toHaveValue('Europe/Paris');
  expect(change).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: 'UTC' } });
  let saved = JSON.parse(change.mock.calls.at(-1)[2].properties.columnConfigs);
  expect(saved.at).toEqual({ ...local.at, timeZone: 'UTC' });
  fireEvent.change(input, { target: { value: '' } });
  saved = JSON.parse(change.mock.calls.at(-1)[2].properties.columnConfigs);
  expect(saved.at.timeZone).toBe('');
  expect(saved.at.dateFormat).toBeUndefined();
  expect(saved.at.format).toBeUndefined();
});
