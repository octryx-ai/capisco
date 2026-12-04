/**
 * The help panel: beside the page, never over it - and still a keyboard citizen.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => ({ resolveHelp: vi.fn(), helpPage: vi.fn(), searchHelp: vi.fn(), languages: vi.fn() }));
const here = vi.hoisted(() => ({ pageId: 12 as number | null, applicationId: 3 as number | null, menuItemId: 40 as number | null }));
const auth = vi.hoisted(() => ({ getBackendUrl: () => '', getApiHeaders: () => ({}), user: null as any, hasRole: (_r: string) => false }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../api', async orig => ({ ...(await orig<any>()), useHelpApi: () => api }));
vi.mock('../../hooks/useCurrentLocation', () => ({ useCurrentLocation: () => here }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'fr' },
    t: (k: string, o?: any) => String(o?.defaultValue ?? k).replace(/\{\{(\w+)\}\}/g, (_: string, n: string) => String(o?.[n] ?? ''))
  })
}));

import { HelpProvider } from '../HelpProvider';
import HelpButton from '../HelpButton';
import HelpPanel from '../HelpPanel';

const doc = (over: any = {}) => ({
  uuid: 'u1',
  slug: 'tickets',
  title: 'Working on tickets',
  html: '<p>Open a case.</p><script>alert(1)</script>',
  language: 'en',
  fallback: false,
  matchedBy: 'PAGE',
  ...over
});
const shell = () =>
  render(
    <MemoryRouter>
      <HelpProvider>
        <main>
          <button type="button">page action</button>
          <HelpButton />
        </main>
        <HelpPanel />
      </HelpProvider>
    </MemoryRouter>
  );
const open = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Help' }));
  return screen.findByTestId('help-panel');
};

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  auth.user = null;
  auth.hasRole = () => false;
  Object.values(api).forEach(f => f.mockReset());
  api.languages.mockResolvedValue([
    { code: 'en', name: 'English', isDefault: true },
    { code: 'fr', name: 'Français', isDefault: false }
  ]);
  api.resolveHelp.mockResolvedValue(doc());
  api.searchHelp.mockResolvedValue([]);
});

describe('HelpPanel', () => {
  it('opens beside the page: no dialog, no overlay, and the page stays usable', async () => {
    shell();
    const panel = await open();
    expect(panel.tagName).toBe('ASIDE');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.querySelector('[aria-modal="true"]')).toBeNull();
    expect(panel.getAttribute('aria-labelledby')).toBeTruthy();
    // Focus moved in, and the page behind can still be clicked.
    expect(panel.contains(document.activeElement)).toBe(true);
    const action = screen.getByRole('button', { name: 'page action' });
    action.focus();
    expect(document.activeElement).toBe(action);
    expect(screen.getByRole('button', { name: 'Help' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('asks for the page, menu item and app the reader is on, in the reader language', async () => {
    shell();
    await open();
    await screen.findByText('Working on tickets');
    expect(api.resolveHelp).toHaveBeenCalledWith({ pageId: 12, menuItemId: 40, applicationId: 3, lang: 'fr' });
    // DOMPurify on the way in: the script never reaches the document.
    expect(screen.getByText('Open a case.')).toBeInTheDocument();
    expect(document.querySelector('[data-testid="help-panel"] script')).toBeNull();
  });

  it('closes on Escape and hands focus back to the "?"', async () => {
    shell();
    const panel = await open();
    fireEvent.keyDown(panel, { key: 'Escape' });
    expect(screen.queryByTestId('help-panel')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Help' })));
  });

  it('says so when the text is not in the reader language', async () => {
    api.resolveHelp.mockResolvedValue(doc({ fallback: true }));
    shell();
    await open();
    expect(await screen.findByTestId('help-fallback')).toHaveTextContent('Not yet available in Français');
  });

  it('shows a quiet empty state with the search when nothing is assigned', async () => {
    api.resolveHelp.mockResolvedValue(null);
    shell();
    await open();
    expect(await screen.findByText('No help for this page yet')).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Search help' })).toBeInTheDocument();
  });

  it('searches, opens a hit, and goes back to where it was', async () => {
    api.searchHelp.mockResolvedValue([{ uuid: 'u2', slug: 'limits', title: 'Order limits', snippet: 'How limits work' }]);
    api.helpPage.mockResolvedValue(doc({ uuid: 'u2', slug: 'limits', title: 'Order limits', html: '<p>Limits.</p>' }));
    shell();
    await open();
    await screen.findByText('Working on tickets');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search help' }), { target: { value: 'limit' } });
    fireEvent.click(await screen.findByRole('button', { name: /Order limits/ }, { timeout: 2000 }));
    expect(api.searchHelp).toHaveBeenCalledWith('limit', 'fr');
    expect(await screen.findByText('Limits.')).toBeInTheDocument();
    expect(api.helpPage).toHaveBeenCalledWith('limits', 'fr');
    // The reader page gets the way back to the page the reader is on.
    expect(screen.getByRole('link', { name: 'Open in its own window' })).toHaveAttribute('href', '/help/limits?from=%2F');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByText('Working on tickets')).toBeInTheDocument();
  });

  it('empties the search with the first Escape and only then closes', async () => {
    shell();
    const panel = await open();
    const search = screen.getByRole('searchbox', { name: 'Search help' });
    fireEvent.change(search, { target: { value: 'abc' } });
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(search).toHaveValue('');
    expect(panel).toBeInTheDocument();
  });

  it('offers "Edit" to an administrator only, straight into the help editor', async () => {
    shell();
    await open();
    await screen.findByText('Working on tickets');
    expect(screen.queryByTestId('help-edit')).toBeNull();
  });

  it('shows the edit link for ADMIN', async () => {
    auth.hasRole = (r: string) => r === 'ADMIN';
    shell();
    await open();
    await screen.findByText('Working on tickets');
    expect(screen.getByRole('link', { name: 'Edit this help page' })).toHaveAttribute('href', '/system/help/u1');
  });
});

describe('HelpPanel width', () => {
  const handle = () => screen.getByRole('separator', { name: 'Help panel width' });
  const width = (panel: HTMLElement) => panel.style.getPropertyValue('--apb-help-width');

  it('is a focusable splitter: arrows widen and narrow it, Home and End go to the limits, and it is remembered per user', async () => {
    auth.user = { username: 'anna' };
    shell();
    const panel = await open();
    const edge = handle();
    expect(edge).toHaveAttribute('tabindex', '0');
    expect(edge).toHaveAttribute('aria-valuenow', '420');
    expect(edge).toHaveAttribute('aria-valuemin', '320');
    // jsdom's window is 1024 wide: 70 % of it.
    expect(edge).toHaveAttribute('aria-valuemax', '716');
    fireEvent.keyDown(edge, { key: 'ArrowLeft' });
    expect(edge).toHaveAttribute('aria-valuenow', '436');
    fireEvent.keyDown(edge, { key: 'ArrowRight', shiftKey: true });
    expect(edge).toHaveAttribute('aria-valuenow', '372');
    fireEvent.keyDown(edge, { key: 'Home' });
    expect(edge).toHaveAttribute('aria-valuenow', '320');
    fireEvent.keyDown(edge, { key: 'End' });
    expect(edge).toHaveAttribute('aria-valuenow', '716');
    expect(width(panel)).toBe('716px');
    expect(localStorage.getItem('capisco.help.width.anna')).toBe('716');
    // Arrows do not leak to the panel: it stays open.
    expect(screen.getByTestId('help-panel')).toBeInTheDocument();
  });

  it('follows the dragged edge, clamps it, and stores it once on release; double-click resets', async () => {
    shell();
    const panel = await open();
    const edge = handle();
    fireEvent.pointerDown(edge, { button: 0, clientX: 600, pointerId: 1 });
    fireEvent.pointerMove(edge, { clientX: 500, pointerId: 1 });
    expect(edge).toHaveAttribute('aria-valuenow', '520');
    expect(localStorage.getItem('capisco.help.width')).toBeNull();
    fireEvent.pointerMove(edge, { clientX: -2000, pointerId: 1 });
    expect(edge).toHaveAttribute('aria-valuenow', '716');
    fireEvent.pointerMove(edge, { clientX: 2000, pointerId: 1 });
    expect(edge).toHaveAttribute('aria-valuenow', '320');
    fireEvent.pointerUp(edge, { clientX: 2000, pointerId: 1 });
    expect(localStorage.getItem('capisco.help.width')).toBe('320');
    expect(width(panel)).toBe('320px');
    fireEvent.doubleClick(edge);
    expect(edge).toHaveAttribute('aria-valuenow', '420');
    expect(localStorage.getItem('capisco.help.width')).toBeNull();
  });

  it('starts from the remembered width, and works without any storage at all', async () => {
    localStorage.setItem('capisco.help.width', '600');
    const { unmount } = shell();
    await open();
    expect(handle()).toHaveAttribute('aria-valuenow', '600');
    unmount();

    sessionStorage.clear();
    // A private window or blocked site data: every access throws.
    const kept = window.localStorage;
    const blocked = () => {
      throw new Error('blocked');
    };
    (window as any).localStorage = { getItem: blocked, setItem: blocked, removeItem: blocked, clear: blocked, key: blocked, length: 0 };
    try {
      shell();
      await open();
      expect(await screen.findByText('Working on tickets')).toBeInTheDocument();
      expect(handle()).toHaveAttribute('aria-valuenow', '420');
      fireEvent.keyDown(handle(), { key: 'ArrowLeft' });
      expect(handle()).toHaveAttribute('aria-valuenow', '436');
    } finally {
      (window as any).localStorage = kept;
    }
  });
});
