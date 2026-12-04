/**
 * The full-page help: readers get it in a frame of their own, never in the
 * platform's navigation; an administrator stays in the platform and gets "Edit".
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';

const api = vi.hoisted(() => ({ resolveHelp: vi.fn(), helpPage: vi.fn(), searchHelp: vi.fn(), languages: vi.fn() }));
const auth = vi.hoisted(() => ({ getBackendUrl: () => '', getApiHeaders: () => ({}), hasRole: (_r: string) => false }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../api', async orig => ({ ...(await orig<any>()), useHelpApi: () => api }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'en' },
    t: (k: string, o?: any) => String(o?.defaultValue ?? k).replace(/\{\{(\w+)\}\}/g, (_: string, n: string) => String(o?.[n] ?? ''))
  })
}));
// The platform layout with its sidebar, as a marker: what matters is whether it is there.
vi.mock('../../components/Layout/Layout', () => ({
  default: () => (
    <div data-testid="platform-layout">
      <nav>Application Platform</nav>
      <Outlet />
    </div>
  )
}));
vi.mock('../../components/Layout/instanceDesign', () => ({ useInstanceDesign: () => ({}), instanceDesignStyle: () => ({}) }));
vi.mock('../../components/common/LanguageSwitcher', () => ({ default: () => <select aria-label="Language" /> }));
vi.mock('../../components/common/ThemeToggle', () => ({ default: () => <button type="button">Theme</button> }));

import HelpShell from '../HelpShell';
import HelpReaderPage, { safeReturnPath } from '../HelpReaderPage';
import HelpContent from '../HelpContent';

const doc = (over: any = {}) => ({ uuid: 'u-77', slug: 'tickets', title: 'Tickets', html: '<p>Open a case.</p>', language: 'en', fallback: false, ...over });
const reader = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/help" element={<HelpShell />}>
          <Route index element={<HelpReaderPage />} />
          <Route path=":slug" element={<HelpReaderPage />} />
        </Route>
        <Route path="/system/help/:uuid" element={<p>help editor</p>} />
        <Route path="*" element={<p>app page</p>} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  Object.values(api).forEach(f => f.mockReset());
  api.languages.mockResolvedValue([{ code: 'en', name: 'English', isDefault: true }]);
  api.helpPage.mockResolvedValue(doc());
  api.resolveHelp.mockResolvedValue(doc({ slug: 'start', title: 'Start' }));
  api.searchHelp.mockResolvedValue([]);
  auth.hasRole = () => false;
});

describe('full-page help', () => {
  it('shows a reader only the help page: own frame, no platform navigation, no edit', async () => {
    reader('/help/tickets?from=%2Fsales%2Forders%3Fq%3D1');
    expect(await screen.findByRole('heading', { name: 'Tickets' })).toBeInTheDocument();
    expect(screen.getByTestId('help-reader-frame')).toBeInTheDocument();
    expect(screen.queryByTestId('platform-layout')).toBeNull();
    expect(screen.queryByText('Application Platform')).toBeNull();
    expect(screen.queryByTestId('help-edit')).toBeNull();
    expect(api.helpPage).toHaveBeenCalledWith('tickets', 'en');
    // The way back is the page the panel was opened on.
    fireEvent.click(screen.getByRole('link', { name: 'Back' }));
    expect(await screen.findByText('app page')).toBeInTheDocument();
  });

  it('keeps an administrator in the platform and offers "Edit" into the help editor', async () => {
    auth.hasRole = (r: string) => r === 'ADMIN';
    reader('/help/tickets');
    expect(await screen.findByRole('heading', { name: 'Tickets' })).toBeInTheDocument();
    expect(screen.getByTestId('platform-layout')).toBeInTheDocument();
    expect(screen.queryByTestId('help-reader-frame')).toBeNull();
    const edit = screen.getByRole('link', { name: 'Edit' });
    expect(edit).toHaveAttribute('href', '/system/help/u-77');
    fireEvent.click(edit);
    expect(await screen.findByText('help editor')).toBeInTheDocument();
  });

  it('offers no edit on a page that does not exist or may not be seen', async () => {
    auth.hasRole = (r: string) => r === 'ADMIN';
    api.helpPage.mockRejectedValue(new Error('404'));
    reader('/help/secret');
    expect(await screen.findByText('This help page does not exist')).toBeInTheDocument();
    expect(screen.queryByTestId('help-edit')).toBeNull();
  });

  it('carries the way back along when a link inside help opens another page', async () => {
    api.searchHelp.mockResolvedValue([{ uuid: 'u2', slug: 'limits', title: 'Order limits' }]);
    reader('/help/tickets?from=%2Fsales%2Forders');
    await screen.findByRole('heading', { name: 'Tickets' });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search help' }), { target: { value: 'limit' } });
    fireEvent.click(await screen.findByRole('button', { name: /Order limits/ }, { timeout: 2000 }));
    await waitFor(() => expect(api.helpPage).toHaveBeenCalledWith('limits', 'en'));
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/sales/orders');
  });

  it('only goes back inside the application', () => {
    expect(safeReturnPath('/sales/orders?x=1')).toBe('/sales/orders?x=1');
    expect(safeReturnPath('https://evil.example')).toBeNull();
    expect(safeReturnPath('//evil.example/x')).toBeNull();
    expect(safeReturnPath('/\\evil.example')).toBeNull();
    expect(safeReturnPath('javascript:alert(1)')).toBeNull();
    expect(safeReturnPath('/help/tickets')).toBeNull();
    expect(safeReturnPath(null)).toBeNull();
  });
});

describe('help screenshots', () => {
  const content = () =>
    render(
      <MemoryRouter>
        <HelpContent html={'<p>See:</p><img src="/shot.png" alt="Case list"><a href="/x"><img src="/icon.png" alt="Linked"></a>'} />
      </MemoryRouter>
    );

  it('open large on a click or Enter and close on Escape, focus back on the picture', async () => {
    content();
    const shot = await screen.findByRole('button', { name: 'Enlarge image: Case list' });
    // A picture that is a link stays a link.
    expect(screen.getByAltText('Linked')).not.toHaveAttribute('data-zoomable');
    fireEvent.click(shot);
    const zoom = screen.getByRole('dialog', { name: 'Case list' });
    expect(zoom.querySelector('img')).toHaveAttribute('src', expect.stringContaining('/shot.png'));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close image' }));
    fireEvent.keyDown(zoom, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(shot));
    fireEvent.keyDown(shot, { key: 'Enter' });
    expect(screen.getByRole('dialog', { name: 'Case list' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close image' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
