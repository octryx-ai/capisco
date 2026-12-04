/**
 * A list row that links to the page the list stands on filters that page in place: the link's values become page
 * parameters, nothing navigates - so the sidebar does not open the same page a second time. A link to another page
 * still navigates.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ListComponent } from '../ListComponent';

const translate = vi.hoisted(() => (key: string, o?: any) => o?.defaultValue ?? key);
vi.mock('i18next', () => ({ default: { t: translate, language: 'en' } }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: translate }) }));
const navigate = vi.hoisted(() => vi.fn());
vi.mock('../../../hooks/useOptionalNavigate', () => ({ useOptionalNavigate: () => navigate }));
vi.mock('../../../hooks/usePageData', () => ({
  usePageQuery: () => ({ exists: true, data: [{ code: 'delivery_email_differs', title: 'Goods go to another e-mail' }], loading: false, error: null }),
  usePageQueryNames: () => ['standout']
}));

const component = (pageId: number) => ({
  id: 'standout-list', type: 'list', content: 'What stands out',
  properties: { queryName: 'standout', titleTemplate: '${title}', link: JSON.stringify({ pageId, params: { code: 'code' } }) }
}) as any;

beforeEach(() => {
  navigate.mockReset();
  (window as any).appBuilderPageId = 261;
  (window as any).appBuilderPageParams = {};
});

it('a link to the own page sets the parameter in place and does not navigate', () => {
  render(<ListComponent component={component(261)} editMode={false} />);
  fireEvent.click(screen.getByText('Goods go to another e-mail'));
  expect((window as any).appBuilderPageParams.code).toBe('delivery_email_differs');
  expect(navigate).not.toHaveBeenCalled();
});

it('a link to another page still navigates', () => {
  render(<ListComponent component={component(184)} editMode={false} />);
  fireEvent.click(screen.getByText('Goods go to another e-mail'));
  expect(navigate).toHaveBeenCalledTimes(1);
  expect(String(navigate.mock.calls[0][0])).toContain('/appbuilder/184/view?code=delivery_email_differs');
});
