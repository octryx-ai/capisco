import React, { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { PageIdentityContext } from '../../../hooks/PageIdentityContext';
import { FilterBarComponent } from '../FilterBarComponent';
import { TableFilterSlot } from '../TableFilterHost';
import { getTableFilterSnapshot, tableFilterScope } from '../TableFilterRegistry';
import { FilterBarProperties } from '../FilterBarProperties';
import { useAppBuilderStore } from '../../../store';
import FilterBar from '../../aggrid/components/FilterBar';

const stable = vi.hoisted(() => ({
  t: (_key: string, options?: any) =>
    String(options?.defaultValue || _key).replace(/\{\{(\w+)\}\}/g, (whole, name) => (options && name in options ? String(options[name]) : whole)),
  i18n: { language: 'en', resolvedLanguage: 'en' }
}));
vi.mock('react-i18next', () => ({ useTranslation: () => stable }));
vi.mock('../../../utils/tenants', () => ({ useTenants: () => true, tenantOptions: () => [], tenantError: () => null }));

const host = (id: string, target: string, count?: string, editMode = false) => (
  <FilterBarComponent
    component={{ id, type: 'filterbar', content: id, properties: { displayMode: 'table', targetComponentId: target, visibleFilterCount: count } } as any}
    editMode={editMode}
  />
);
function Owner({ id, inline = true, editMode = false, onApply = () => {} }: { id: string; inline?: boolean; editMode?: boolean; onApply?: () => void }) {
  const [value, setValue] = useState(0);
  return (
    <TableFilterSlot tableId={id} editMode={editMode} inlineEnabled={inline} renderInline={children => <div data-testid={'inline-' + id}>{children}</div>}>
      {({ external, visibleFilterCount }) => (
        <div data-testid={'controls-' + id} data-mode={external ? 'workspace' : 'inline'}>
          <span>
            {id}:{value}:{visibleFilterCount}
          </span>
          <button
            onClick={() => {
              setValue(n => n + 1);
              onApply();
            }}
          >
            Change {id}
          </button>
        </div>
      )}
    </TableFilterSlot>
  );
}
afterEach(() => {
  cleanup();
  delete (window as any).appBuilderPageFilters;
  useAppBuilderStore.getState().setContainers([]);
  vi.restoreAllMocks();
});

test('one owner state moves into the host and returns inline on host unmount without changing its callback or count', () => {
  const onApply = vi.fn();
  const App = ({ withHost }: { withHost: boolean }) => (
    <PageIdentityContext.Provider value={81}>
      {withHost && host('external', 'ta-grid', '9')}
      <Owner id="ta-grid" onApply={onApply} />
    </PageIdentityContext.Provider>
  );
  const view = render(<App withHost={false} />);
  expect(screen.getByTestId('inline-ta-grid')).toHaveTextContent('ta-grid:0:6');
  fireEvent.click(screen.getByText('Change ta-grid'));
  expect(onApply).toHaveBeenCalledTimes(1);
  view.rerender(<App withHost={true} />);
  expect(screen.queryByTestId('inline-ta-grid')).toBeNull();
  expect(within(screen.getByLabelText('external')).getByTestId('controls-ta-grid')).toHaveTextContent('ta-grid:1:9');
  fireEvent.click(screen.getByText('Change ta-grid'));
  expect(onApply).toHaveBeenCalledTimes(2);
  view.rerender(<App withHost={false} />);
  expect(screen.getByTestId('inline-ta-grid')).toHaveTextContent('ta-grid:2:6');
});

test('the same table id on another page and other tables cannot steal the host', () => {
  render(
    <>
      <PageIdentityContext.Provider value={81}>
        {host('page81', 'grid-a')}
        <Owner id="grid-a" />
        <Owner id="grid-b" />
      </PageIdentityContext.Provider>
      <PageIdentityContext.Provider value={82}>
        {host('page82', 'grid-a', '3')}
        <Owner id="grid-a" />
      </PageIdentityContext.Provider>
    </>
  );
  expect(within(screen.getByLabelText('page81')).getByText('grid-a:0:6')).toBeVisible();
  expect(within(screen.getByLabelText('page82')).getByText('grid-a:0:3')).toBeVisible();
  expect(screen.getByTestId('inline-grid-b')).toBeVisible();
  expect(screen.getAllByTestId('controls-grid-a')).toHaveLength(2);
});

test('a duplicate host explains the conflict; the remaining host takes over when the first unmounts', () => {
  const App = ({ first }: { first: boolean }) => (
    <PageIdentityContext.Provider value={90}>
      {first && host('first', 'linked')} {host('second', 'linked')}
      <Owner id="linked" />
    </PageIdentityContext.Provider>
  );
  const view = render(<App first={true} />);
  expect(within(screen.getByLabelText('first')).getByTestId('controls-linked')).toBeVisible();
  expect(within(screen.getByLabelText('second')).getByText('A filter widget is already connected to this table.')).toBeVisible();
  expect(screen.getAllByTestId('controls-linked')).toHaveLength(1);
  view.rerender(<App first={false} />);
  expect(within(screen.getByLabelText('second')).getByTestId('controls-linked')).toBeVisible();
});

test('a hidden/unmounted target reports unavailable instead of leaving a blank connected host', () => {
  const App = ({ visible }: { visible: boolean }) => (
    <PageIdentityContext.Provider value={133}>
      {host('card-filters', 'card-grid')}
      {visible && <Owner id="card-grid" inline={false} />}
    </PageIdentityContext.Provider>
  );
  const view = render(<App visible={true} />);
  expect(screen.getByTestId('controls-card-grid')).toBeVisible();
  view.rerender(<App visible={false} />);
  expect(screen.getByText('Target table is unavailable or hidden.')).toBeVisible();
  expect(screen.queryByTestId('controls-card-grid')).toBeNull();
  view.rerender(<App visible={true} />);
  expect(screen.queryByText('Target table is unavailable or hidden.')).toBeNull();
  expect(screen.getByTestId('controls-card-grid')).toBeVisible();
});

test('missing page identity cannot connect using a global fallback and editor mode never registers', () => {
  (window as any).appBuilderPageId = 81;
  const view = render(
    <>
      {host('no-page', 'grid')}
      <Owner id="grid" />
    </>
  );
  expect(screen.getByText('Page context for table filters is unavailable.')).toBeVisible();
  expect(screen.getByTestId('inline-grid')).toBeVisible();
  view.unmount();
  render(
    <PageIdentityContext.Provider value={81}>
      {host('editor', 'grid', undefined, true)}
      <Owner id="grid" editMode />
    </PageIdentityContext.Provider>
  );
  expect(screen.getByText('Filters for grid. Fields and saved views come from the table.')).toBeVisible();
  expect(getTableFilterSnapshot(tableFilterScope(81, 'grid'))).toMatchObject({ tableCount: 0, hostCount: 0, target: null });
  delete (window as any).appBuilderPageId;
});

test('Table mode does not reset page filters, publish global events or perform network calls', () => {
  (window as any).appBuilderPageFilters = { tenant: '57', period: '7d' };
  const onGlobal = vi.fn(),
    fetch = vi.spyOn(globalThis, 'fetch');
  document.addEventListener('appbuilder-filters-changed', onGlobal);
  render(
    <PageIdentityContext.Provider value={81}>
      {host('table', 'grid')}
      <Owner id="grid" />
    </PageIdentityContext.Provider>
  );
  fireEvent.click(screen.getByText('Change grid'));
  expect((window as any).appBuilderPageFilters).toEqual({ tenant: '57', period: '7d' });
  expect(onGlobal).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
  document.removeEventListener('appbuilder-filters-changed', onGlobal);
});

test('the real table FilterBar and saved-view callbacks render externally without a second filter owner', () => {
  const onEdit = vi.fn(),
    onTab = vi.fn(),
    onApply = vi.fn();
  render(
    <PageIdentityContext.Provider value={81}>
      {host('full-ui', 'grid')}
      <TableFilterSlot tableId="grid" editMode={false} inlineEnabled renderInline={children => <>{children}</>}>
        {({ external, visibleFilterCount }) => (
          <FilterBar
            presentation={external ? 'workspace' : undefined}
            visibleFilterCount={visibleFilterCount}
            activeFilters={[
              { column: 'customer', value: 'Example shop', operator: 'equals', type: 'string', source: 'system', active: true, label: 'Customer' } as any
            ]}
            onRemoveFilter={() => {}}
            onEditFilter={onEdit}
            onClearAll={() => {}}
            columnConfigs={{ customer: { title: 'Customer' } }}
            columns={['customer']}
            enforceRequired={false}
            onLoadData={onApply}
            systemFilterTabs={
              [
                { id: 'default', name: 'Default', filters: [] },
                { id: 'mine', name: 'My view', filters: [] }
              ] as any
            }
            activeTabId="default"
            onTabChange={onTab}
          />
        )}
      </TableFilterSlot>
    </PageIdentityContext.Provider>
  );
  const external = within(screen.getByLabelText('full-ui'));
  fireEvent.click(external.getByRole('button', { name: 'Edit filter: Customer' }));
  expect(onEdit).toHaveBeenCalledWith('customer');
  fireEvent.change(external.getByRole('combobox', { name: 'Saved view' }), { target: { value: 'mine' } });
  expect(onTab).toHaveBeenCalledWith('mine');
  fireEvent.click(external.getByRole('button', { name: 'Apply' }));
  expect(onApply).toHaveBeenCalledTimes(1);
});

test('Builder offers current page tables, preserves missing targets and retains legacy field configuration on mode change', () => {
  act(() =>
    useAppBuilderStore.getState().setContainers([
      {
        id: 'one',
        type: 'container',
        layout: 'full',
        components: [
          { id: 'grid-a', type: 'aggrid', content: 'Orders', properties: {} },
          { id: 'other', type: 'text', content: 'Text', properties: {} }
        ]
      }
    ] as any)
  );
  const update = vi.fn();
  render(
    <FilterBarProperties
      component={
        { id: 'filters', type: 'filterbar', properties: { displayMode: 'table', targetComponentId: 'missing', filters: '[{"name":"legacy"}]' } } as any
      }
      containerId="one"
      onUpdateComponent={update}
    />
  );
  const select = screen.getByRole('combobox', { name: 'Target table' });
  expect(within(select).getByRole('option', { name: 'Orders (grid-a)' })).toBeVisible();
  expect(within(select).getByRole('option', { name: 'missing · unavailable' })).toBeDisabled();
  expect(screen.queryByRole('option', { name: 'Text (other)' })).toBeNull();
  fireEvent.change(select, { target: { value: 'grid-a' } });
  expect(update).toHaveBeenLastCalledWith('filters', 'one', {
    properties: { displayMode: 'table', targetComponentId: 'grid-a', filters: '[{"name":"legacy"}]' }
  });
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Visible filter chips' }), { target: { value: '10' } });
  expect(update.mock.lastCall?.[2].properties.visibleFilterCount).toBe('10');
});
