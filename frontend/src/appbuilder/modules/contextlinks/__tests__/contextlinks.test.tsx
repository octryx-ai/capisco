import React from 'react';
import { render, screen, act, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ContextLinksComponent, ContextLinksProperties } from '../index';
import { LinkDefinitionEditor } from '../LinkDefinitionEditor';
import { PageIdentityContext } from '../../../hooks/PageIdentityContext';
import { announceSelection, clearSelection } from '../../../utils/selection';
import { settleResponses } from '../../../../testing/settleResponses';
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string) => key }) }));
vi.mock('../../../utils/backend', () => ({ getBackendUrl: () => '', getAuthHeaders: () => ({}) }));
const selected = { tenant: 7, customer: 'M1', time: '2026-10-01T12:00:00Z' };
const links = [
  {
    label: 'Customer comparison',
    pageId: 23,
    params: { tenant: 'tenant', custid: 'customer', date_from: { field: 'time', transform: 'date', offsetDays: -7 } }
  },
  { label: 'Denied comparison', pageId: 26, params: { tenant: 'tenant' } }
];
const component: any = { id: 'context-1', type: 'contextlinks', properties: { selectionComponentId: 'grid-1', links: JSON.stringify(links) } };
function renderLinks(c = component, pageId = 81) {
  return render(
    <MemoryRouter>
      <PageIdentityContext.Provider value={pageId}>
        <ContextLinksComponent component={c} editMode={false} />
      </PageIdentityContext.Provider>
    </MemoryRouter>
  );
}
beforeEach(() => {
  clearSelection();
  (window as any).appBuilderPageId = 81;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: any) => ({ ok: true, json: async () => ({ canView: String(url).includes('/23/') }) }))
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  clearSelection();
});
test('permission and complete context gate parameterized links', async () => {
  announceSelection([selected], 'grid-1');
  renderLinks();
  const link = await screen.findByRole('link', { name: 'Customer comparison' });
  expect(link.getAttribute('href')).toContain('tenant=7&custid=M1&date_from=2026-09-24');
  expect(screen.queryByRole('link', { name: 'Denied comparison' })).not.toBeInTheDocument();
  act(() => announceSelection([{ tenant: 7, time: selected.time }], 'grid-1'));
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
});
test('multi selection clears links even when first row is unchanged', async () => {
  announceSelection([selected], 'grid-1');
  renderLinks();
  await screen.findByRole('link', { name: 'Customer comparison' });
  act(() => announceSelection([selected, { ...selected, customer: 'M2' }], 'grid-1'));
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
});
test('selection from another owner or resolved page cannot supply links', async () => {
  announceSelection([selected], 'another-grid');
  const view = renderLinks();
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  await settleResponses();
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
  act(() => announceSelection([selected], 'grid-1'));
  await screen.findByRole('link', { name: 'Customer comparison' });
  view.rerender(
    <MemoryRouter>
      <PageIdentityContext.Provider value={82}>
        <ContextLinksComponent component={component} editMode={false} />
      </PageIdentityContext.Provider>
    </MemoryRouter>
  );
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
});
test('denied and failed destination permission checks hide links', async () => {
  vi.mocked(fetch).mockRejectedValue(new Error('unavailable'));
  announceSelection([selected], 'grid-1');
  renderLinks();
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  await settleResponses();
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
});
test('custom selection variable uses its own membership list', async () => {
  const w = window as any;
  w.customRow = selected;
  w.customRows = [selected];
  w.capiscoSelectionPageId = 81;
  w.capiscoSelectedRowOwner = 'grid-1';
  renderLinks({ ...component, properties: { ...component.properties, listenTo: 'customRow' } });
  await screen.findByRole('link', { name: 'Customer comparison' });
  act(() => {
    w.customRows = [selected, {}];
    document.dispatchEvent(new CustomEvent('assistant-context-changed'));
  });
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
  delete w.customRow;
  delete w.customRows;
});
test('malformed link entries do not crash viewer', () => {
  renderLinks({ ...component, properties: { links: '[null,3,"x"]' } });
  expect(screen.getByText('contextLinks.contextEmpty')).toBeInTheDocument();
});
test('invalid parameter specifications remain repairable and owner setting is visible', () => {
  const update = vi.fn();
  const { unmount } = render(<LinkDefinitionEditor value={{ pageId: 23, params: { tenant: null } }} onChange={update} />);
  fireEvent.change(screen.getByLabelText('contextLinks.editor.sourceField'), { target: { value: 'tenant_id' } });
  expect(update.mock.calls[0][0].params.tenant.field).toBe('tenant_id');
  unmount();
  render(<ContextLinksProperties component={component} containerId="container" onUpdateComponent={update} />);
  fireEvent.change(screen.getByLabelText('contextLinks.editor.selectionComponentId'), { target: { value: 'new-grid' } });
  expect(update.mock.calls.at(-1)?.[2].properties.selectionComponentId).toBe('new-grid');
});

test('router basename creates a single deployment prefix and clicks the configured destination', async () => {
  announceSelection([selected], 'grid-1');
  render(
    <MemoryRouter basename="/capisco" initialEntries={['/capisco/appbuilder/81/view']}>
      <PageIdentityContext.Provider value={81}>
        <ContextLinksComponent component={component} editMode={false} />
      </PageIdentityContext.Provider>
    </MemoryRouter>
  );
  const link = await screen.findByRole('link', { name: 'Customer comparison' });
  expect(link.getAttribute('href')).toBe('/capisco/appbuilder/23/view?tenant=7&custid=M1&date_from=2026-09-24');
  fireEvent.click(link);
  expect(link.getAttribute('href')).not.toContain('/capisco/capisco/');
});
