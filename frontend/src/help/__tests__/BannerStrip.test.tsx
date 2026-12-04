/**
 * The banner strip: which banner says what, how loudly, and which ones can go.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => ({ activeBanners: vi.fn(), dismissBanner: vi.fn() }));
const auth = vi.hoisted(() => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../api', async orig => ({ ...(await orig<any>()), useHelpApi: () => api }));
vi.mock('../../hooks/useCurrentLocation', () => ({ useCurrentLocation: () => ({ applicationId: 7 }) }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'fr-CA' },
    t: (k: string, o?: any) => String(o?.defaultValue ?? k).replace(/\{\{(\w+)\}\}/g, (_: string, n: string) => String(o?.[n] ?? ''))
  })
}));

import BannerStrip, { untilLabel } from '../BannerStrip';

const banner = (over: any) => ({
  uuid: over.uuid,
  kind: 'INFO',
  dismissible: true,
  title: 'T',
  message: 'M',
  linkUrl: null,
  endsAt: null,
  fallback: false,
  ...over
});
const show = async (list: any[]) => {
  api.activeBanners.mockResolvedValue(list);
  const view = render(
    <MemoryRouter>
      <BannerStrip />
    </MemoryRouter>
  );
  await waitFor(() => expect(api.activeBanners).toHaveBeenCalled());
  return view;
};
beforeEach(() => {
  api.activeBanners.mockReset();
  api.dismissBanner.mockReset().mockResolvedValue({});
});

describe('BannerStrip', () => {
  it('asks for the current app in the UI language', async () => {
    await show([]);
    expect(api.activeBanners).toHaveBeenCalledWith('fr', 7);
    expect(screen.queryByTestId('banner-strip')).toBeNull();
  });

  it('announces information politely and warnings and maintenance as alerts', async () => {
    await show([
      banner({ uuid: 'm', kind: 'MAINTENANCE', dismissible: false, title: 'Planned downtime', endsAt: '2026-10-23T16:30:00Z' }),
      banner({ uuid: 'w', kind: 'WARNING', title: 'Heads up' }),
      banner({ uuid: 'i', kind: 'INFO', title: 'Release notes' })
    ]);
    const rows = await screen.findAllByText(/Planned downtime|Heads up|Release notes/);
    expect(rows).toHaveLength(3);
    expect(screen.getByText('Planned downtime').closest('[data-kind]')?.getAttribute('role')).toBe('alert');
    expect(screen.getByText('Heads up').closest('[data-kind]')?.getAttribute('role')).toBe('alert');
    expect(screen.getByText('Release notes').closest('[data-kind]')?.getAttribute('role')).toBe('status');
    expect(screen.getByText(/^until \d/)).toBeInTheDocument();
  });

  it('never offers to close maintenance, even if the server said dismissible', async () => {
    await show([banner({ uuid: 'm', kind: 'MAINTENANCE', dismissible: true, title: 'Planned downtime' })]);
    await screen.findByText('Planned downtime');
    expect(screen.queryByRole('button', { name: 'Dismiss' })).toBeNull();
  });

  it('closes a dismissible banner at once and tells the server', async () => {
    await show([banner({ uuid: 'i1', title: 'Release notes' })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('New')).toBeNull();
    expect(api.dismissBanner).toHaveBeenCalledWith('i1');
  });

  it('stacks three and folds the rest behind "+n more"', async () => {
    await show([1, 2, 3, 4, 5].map(n => banner({ uuid: `b${n}`, title: `B${n}` })));
    await screen.findByText('B1');
    expect(screen.queryByText('B4')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '+2 more' }));
    expect(screen.getByText('B5')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show fewer' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('polls once a minute while the tab is visible, and not while hidden', async () => {
    vi.useFakeTimers();
    try {
      api.activeBanners.mockResolvedValue([]);
      render(
        <MemoryRouter>
          <BannerStrip />
        </MemoryRouter>
      );
      expect(api.activeBanners).toHaveBeenCalledTimes(1);
      await act(async () => {
        vi.advanceTimersByTime(60000);
      });
      expect(api.activeBanners).toHaveBeenCalledTimes(2);
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      await act(async () => {
        vi.advanceTimersByTime(60000);
      });
      expect(api.activeBanners).toHaveBeenCalledTimes(2);
    } finally {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      vi.useRealTimers();
    }
  });

  it('writes the end of maintenance as a time today and with the day otherwise', () => {
    const now = new Date(2026, 9, 23, 10, 0);
    expect(untilLabel(new Date(2026, 9, 23, 18, 30).toISOString(), 'fr', now)).toBe('18:30');
    expect(untilLabel(new Date(2026, 9, 24, 6, 0).toISOString(), 'fr', now)).toMatch(/24.*06:00/);
  });
});
