/** Verify the unread count, literal user-written content and safe notification navigation. */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { settleResponses } from '../../../testing/settleResponses';

const service = vi.hoisted(() => ({
  getUnreadCount: vi.fn(),
  list: vi.fn(),
  markRead: vi.fn()
}));
const navigate = vi.hoisted(() => vi.fn());

vi.mock('../../../services/notificationService', () => ({
  default: service,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 50
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => navigate
}));

/** Keys the installation knows in the viewer's language (a localized wording here); everything else falls back to the default. */
const TEXTS = vi.hoisted(() => ({
  'monitoring.alert.HighErrorRate.title': 'Error rate high at {{tenant}}',
  'monitoring.alert.HighErrorRate.text': 'Over 1 % of requests failed.'
}) as Record<string, string>);

vi.mock('react-i18next', () => ({
  // As i18next does: the English default from the call applies when the key is
  // missing from the database, and {{count}} is filled in.
  useTranslation: () => ({
    t: (key, fallback, options) => {
      /*
       * The load-bearing part of this mock: `title` and `text` are content and must never reach a key lookup. Anything
       * with a space is a typed sentence, and seeing it here is the bug this file catches.
       */
      if (!/^[a-zA-Z][\w.]*$/.test(key)) {
        throw new Error(`t() was called with content instead of a key: ${key}`);
      }
      const known = TEXTS[key];
      const text = known ?? (typeof fallback === 'string' ? fallback : key);
      if (options && typeof options === 'object') {
        return text.replace(/\{\{(\w+)\}\}/g, (all, name) => (options[name] !== undefined ? String(options[name]) : all));
      }
      return text;
    },
    i18n: { language: 'en' }
  })
}));

import NotificationBell from '../NotificationBell';

const row = (over = {}) => ({
  id: 1,
  category: 'APPROVAL',
  severity: 'INFO',
  title: 'Approval overdue for case 1001',
  text: 'The four-eyes check has been waiting since yesterday.',
  link: '/workflows/approvals',
  createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
  readAt: null,
  sourceType: 'WORKFLOW',
  sourceId: 'run-1',
  ...over
});

/** userEvent is not a dependency here, so the clicks are fired directly. */
const click = async (element) => {
  await act(async () => {
    fireEvent.click(element);
    await Promise.resolve();
  });
};

const openPanel = async () => {
  await click(screen.getByTestId('notification-bell'));
  return waitFor(() => screen.getByTestId('notification-panel'));
};

describe('NotificationBell', () => {
  beforeEach(() => {
    service.getUnreadCount.mockReset().mockResolvedValue(0);
    service.list.mockReset().mockResolvedValue([]);
    service.markRead.mockReset().mockResolvedValue(undefined);
    navigate.mockReset();
  });

  it('keeps the bell accessible without an empty count badge at zero', async () => {
    render(<NotificationBell />);
    await waitFor(() => expect(service.getUnreadCount).toHaveBeenCalled());
    await settleResponses();
    expect(screen.queryByTestId('notification-badge')).toBeNull();
    expect(screen.getByRole('button', {name:'Notifications'})).toBeEnabled();
  });

  it('keeps the bell usable without an invented count when the backend does not answer', async () => {
    service.getUnreadCount.mockRejectedValue(new Error('not built yet'));
    render(<NotificationBell />);

    await waitFor(() => expect(service.getUnreadCount).toHaveBeenCalled());
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByTestId('notification-badge')).toBeNull();
    expect(screen.getByRole('button', {name:'Notifications'})).toBeEnabled();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the real count above zero, and does not paint it red', async () => {
    service.getUnreadCount.mockResolvedValue(7);
    render(<NotificationBell />);

    const badge = await screen.findByTestId('notification-badge');
    await waitFor(() => expect(badge.textContent).toBe('7'));
    // The count endpoint carries no severity. Red would be a claim we cannot back.
    expect(badge.className).not.toContain('bg-red');
    expect(badge.className).toContain('bg-blue-700');
  });

  it('caps the visible count while retaining the full accessible unread count', async () => {
    service.getUnreadCount.mockResolvedValue(150);
    render(<NotificationBell />);
    await waitFor(() => expect(screen.getByTestId('notification-badge').textContent).toBe('99+'));
    expect(screen.getByRole('button', {name:'Notifications, 150 unread'})).toBeEnabled();
  });

  it('offers a real empty state instead of an empty box', async () => {
    render(<NotificationBell />);
    await openPanel();

    const empty = await screen.findByTestId('notification-empty');
    expect(empty.textContent).toContain('No notifications');
    expect(empty.textContent).toContain('Messages from workflows appear here.');
  });

  it('renders title and text exactly as the author typed them', async () => {
    service.list.mockResolvedValue([row()]);
    render(<NotificationBell />);
    await openPanel();

    // Not a key, not a translated variant: the literal wording.
    expect(await screen.findByText('Approval overdue for case 1001')).toBeInTheDocument();
    expect(screen.getByText('The four-eyes check has been waiting since yesterday.')).toBeInTheDocument();
  });

  it('shows a platform notification from its key in the viewer language, filled with its values', async () => {
    service.list.mockResolvedValue([row({
      category: 'SYSTEM', severity: 'CRITICAL', sourceType: 'MONITORING_ALERT', sourceId: 'f'.repeat(64),
      title: 'Errors for Contoso', text: 'More than 1 % errors.',
      titleKey: 'monitoring.alert.HighErrorRate.title', textKey: 'monitoring.alert.HighErrorRate.text',
      params: { tenant: 'Contoso', alertname: 'HighErrorRate' }
    })]);
    render(<NotificationBell />);
    await openPanel();

    expect(await screen.findByText('Error rate high at Contoso')).toBeInTheDocument();
    expect(screen.getByText('Over 1 % of requests failed.')).toBeInTheDocument();
    expect(screen.queryByText('Errors for Contoso')).toBeNull();
  });

  it('falls back to the stored wording when the key is unknown, and never looks up a malformed key', async () => {
    service.list.mockResolvedValue([
      row({ id: 1, title: 'Monitoring alert ServiceNew', titleKey: 'monitoring.alert.generic.title', params: { alertname: 'ServiceNew' } }),
      row({ id: 2, title: 'Typed by an author', titleKey: 'not a key at all' })
    ]);
    render(<NotificationBell />);
    await openPanel();

    expect(await screen.findByText('Monitoring alert ServiceNew')).toBeInTheDocument();
    expect(screen.getByText('Typed by an author')).toBeInTheDocument();
  });

  it('gives an INFO notification the info tone, never the danger tone', async () => {
    service.list.mockResolvedValue([row({ severity: 'INFO' })]);
    render(<NotificationBell />);
    await openPanel();

    const pill = await screen.findByText('Info');
    expect(pill.className).toContain('badge-info');
    expect(pill.className).not.toContain('badge-danger');
  });

  it('gives a CRITICAL notification the danger tone', async () => {
    service.list.mockResolvedValue([row({ severity: 'CRITICAL' })]);
    render(<NotificationBell />);
    await openPanel();

    const pill = await screen.findByText('Critical');
    expect(pill.className).toContain('badge-danger');
  });

  it('shows how old an entry is, in words', async () => {
    service.list.mockResolvedValue([row()]);
    render(<NotificationBell />);
    await openPanel();

    const entry = await screen.findByTestId('notification-row-1');
    expect(entry.textContent).toContain('10 minutes ago');
    expect(entry.textContent).toContain('Approval');
  });

  it('marks a row read and navigates through the router', async () => {
    service.getUnreadCount.mockResolvedValue(1);
    service.list.mockResolvedValue([row()]);
    render(<NotificationBell />);
    await openPanel();

    await click(await screen.findByTestId('notification-row-1'));

    await waitFor(() => expect(service.markRead).toHaveBeenCalledWith(1));
    expect(navigate).toHaveBeenCalledWith('/workflows/approvals');
    await waitFor(() => expect(screen.queryByTestId('notification-badge')).toBeNull());
  });

  it('refuses to follow an address that leaves the application', async () => {
    service.list.mockResolvedValue([row({ link: 'https://evil.example/steal' })]);
    render(<NotificationBell />);
    await openPanel();

    await click(await screen.findByTestId('notification-row-1'));

    // Read, yes - but nowhere near a jump.
    await waitFor(() => expect(service.markRead).toHaveBeenCalledWith(1));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('refuses a protocol-relative address, which only looks like a path', async () => {
    service.list.mockResolvedValue([row({ link: '//evil.example/steal' })]);
    render(<NotificationBell />);
    await openPanel();

    await click(await screen.findByTestId('notification-row-1'));
    await waitFor(() => expect(service.markRead).toHaveBeenCalledWith(1));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('tells the list apart from the count: the list is fetched when the panel opens', async () => {
    render(<NotificationBell />);

    await waitFor(() => expect(service.getUnreadCount).toHaveBeenCalled());
    expect(service.list).not.toHaveBeenCalled();

    await openPanel();
    await waitFor(() => expect(service.list).toHaveBeenCalledTimes(1));
  });

  it('says so when the list cannot be loaded, rather than claiming there is nothing', async () => {
    service.list.mockRejectedValue(new Error('boom'));
    render(<NotificationBell />);
    await openPanel();

    const failure = await screen.findByTestId('notification-error');
    expect(failure.textContent).toContain('could not be loaded');
    expect(screen.queryByTestId('notification-empty')).toBeNull();
  });

  it('does not ask anything while nobody is signed in', async () => {
    render(<NotificationBell enabled={false} />);
    await act(async () => { await Promise.resolve(); });

    expect(service.getUnreadCount).not.toHaveBeenCalled();
  });
});
