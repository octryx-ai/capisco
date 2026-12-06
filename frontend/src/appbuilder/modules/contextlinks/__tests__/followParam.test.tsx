/** Context links that follow a page parameter show without a selected row (followParam). */
import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ContextLinksComponent } from '../index';
import { PageIdentityContext } from '../../../hooks/PageIdentityContext';
import { clearSelection } from '../../../utils/selection';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string) => key }) }));
vi.mock('../../../utils/backend', () => ({ getBackendUrl: () => '', getAuthHeaders: () => ({}) }));

const component: any = {
  id: 'links',
  type: 'contextlinks',
  properties: { followParam: 'case_id', links: JSON.stringify([{ label: 'Case detail', pageId: 23, params: { case: 'case_id' } }]) }
};
const draw = () =>
  render(
    <MemoryRouter>
      <PageIdentityContext.Provider value={81}>
        <ContextLinksComponent component={component} editMode={false} />
      </PageIdentityContext.Provider>
    </MemoryRouter>
  );

beforeEach(() => {
  clearSelection();
  (window as any).appBuilderPageId = 81;
  (window as any).appBuilderPageParams = {};
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ canView: true }) })));
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete (window as any).appBuilderPageParams;
});

test('no link while the parameter is empty, the link once it has a value', async () => {
  draw();
  expect(screen.queryByRole('link')).toBeNull();
  act(() => {
    (window as any).appBuilderPageParams = { case_id: 'C-17' };
    document.dispatchEvent(new CustomEvent('page-param-changed', { detail: { name: 'case_id', value: 'C-17' } }));
  });
  await waitFor(() => expect(screen.getByRole('link', { name: 'Case detail' }).getAttribute('href')).toBe('/appbuilder/23/view?case=C-17'));
});
