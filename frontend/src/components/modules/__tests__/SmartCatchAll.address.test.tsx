import React from 'react';
import {cleanup, render, screen, waitFor} from '@testing-library/react';
import {MemoryRouter, useLocation} from 'react-router-dom';
import SmartCatchAll from '../SmartCatchAll';
import {friendlyPageUrl} from '../../../appbuilder/utils/slug';

// Readable addresses come from the maintained ENGLISH address of the application and the page - not from the stored
// (here French) name and never from a translated label. Example: application 34 "Gestion des commandes (copie)", shown as
// "Order Management" through its translation; its pages live in a design other than design 1.
const fixture = vi.hoisted(() => ({
  urls: [] as string[],
  apps: [] as unknown[],
  pages: {} as Record<string, unknown[]>,
}));
vi.mock('axios', () => ({default: {get: async () => ({data: []})}}));
vi.mock('../../../context/AuthContext', () => ({useAuth: () => ({getApiHeaders: () => ({}), getBackendUrl: () => '/api-base'})}));
vi.mock('../../../utils/apiCache', () => ({cachedGet: async (url: string) => {
  fixture.urls.push(url);
  if (url.endsWith('/api/applications/mine')) return fixture.apps;
  const match = url.match(/\/api\/appbuilder\/v2\/applications\/(\d+)\/pages$/);
  if (match) return fixture.pages[match[1]] || [];
  throw new Error(`unexpected ${url}`);
}}));
vi.mock('../ModuleHost', () => ({default: () => <div>Module</div>}));
vi.mock('../../Layout/NotFound/NotFound', () => ({default: () => <div>Not found</div>}));
vi.mock('../../../appbuilder/AppBuilderViewer', () => {
  const Viewer = ({pageIdOverride}: {pageIdOverride: string}) => {
    const location = useLocation();
    return <output data-testid="page">{pageIdOverride}@{location.pathname}{location.search}</output>;
  };
  return {default: Viewer};
});

const orderManagement = {id: 34, name: 'Gestion des commandes (copie)', slug: 'order-management', type: 'BUILDER',
  startPath: '/order-management/analytics'};
const salesInsights = {id: 7, name: 'Sales Insights', slug: null, type: 'BUILDER',
  startPath: '/sales-insights/revenue-overview'};
const empty = {id: 9, name: 'Empty', slug: null, type: 'BUILDER', startPath: null};

beforeEach(() => {
  fixture.urls = [];
  fixture.apps = [orderManagement, salesInsights, empty];
  fixture.pages = {
    34: [{id: 662, name: 'Commandes · Analyse', slug: 'analytics', applicationId: 34},
      {id: 496, name: 'Commandes (v2)', slug: 'orders', applicationId: 34}],
    7: [{id: 12, name: 'Revenue Overview', slug: null, applicationId: 7}],
  };
  sessionStorage.clear();
});
afterEach(cleanup);

const open = (path: string) => render(<MemoryRouter initialEntries={[path]}><SmartCatchAll/></MemoryRouter>);
const page = async (text: string) => waitFor(() => expect(screen.getByTestId('page')).toHaveTextContent(text));

test('the English address of application and page opens the page, from any design', async () => {
  open('/order-management/orders?tenant_id=57');
  await page('496@/order-management/orders?tenant_id=57');
  expect(fixture.urls).toContain('/api-base/api/appbuilder/v2/applications/34/pages');
  expect(sessionStorage.getItem('currentAppId')).toBe('34');
});

test('an application root opens its start page instead of a 404', async () => {
  open('/order-management');
  await page('662@/order-management/analytics');
  cleanup();
  open('/sales-insights/');
  await page('12@/sales-insights/revenue-overview');
});

test('an application root without any start page stays a 404', async () => {
  open('/empty');
  await waitFor(() => expect(screen.getByText('Not found')).toBeInTheDocument());
});

test('the address the stored French name gave is led to the English one, parameters included', async () => {
  open('/gestion-des-commandes-copie/commandes-v2?order_id=7');
  await page('496@/order-management/orders?order_id=7');
});

test('an unknown page of a known application is a 404', async () => {
  open('/order-management/nowhere');
  await waitFor(() => expect(screen.getByText('Not found')).toBeInTheDocument());
});

test('the technical viewer URL is led to the English address the server names', () => {
  // AppBuilderViewer on /appbuilder/{id}/view: applicationSlug from the layout response wins over the stored name
  expect(friendlyPageUrl('order-management', 'Commandes · Analyse', 'analytics')).toBe('/order-management/analytics');
  expect(friendlyPageUrl(undefined, 'Commandes · Analyse', 'analytics')).toBeNull();
});
