/**
 * The poll behind the bell: tested is the schedule, not the rendering. How often it asks, when it stops and what a
 * broken backend does to the rhythm are invisible on screen but decide the load on a restarting backend.
 */
import { act, renderHook, waitFor } from '@testing-library/react';

const service = vi.hoisted(() => ({
  getUnreadCount: vi.fn(),
  list: vi.fn(),
  markRead: vi.fn()
}));

vi.mock('../../services/notificationService', () => ({
  default: service,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 50
}));

import useNotifications, {
  POLL_INTERVAL_MS,
  BACKOFF_INTERVAL_MS
} from '../useNotifications';

/** Pretend the tab is visible or hidden - jsdom always claims "visible". */
const setVisibility = (state) => {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
};

/** Let the promise inside the hook settle while the clock is frozen. */
const settle = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

/** Move the clock on and let whatever that started finish. */
const advance = async (ms) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

describe('useNotifications', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    service.getUnreadCount.mockReset().mockResolvedValue(0);
    service.list.mockReset().mockResolvedValue([]);
    service.markRead.mockReset().mockResolvedValue(undefined);
    setVisibility('visible');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads the count once on mount and then every minute', async () => {
    service.getUnreadCount.mockResolvedValue(4);
    const { result } = renderHook(() => useNotifications());

    await settle();
    expect(service.getUnreadCount).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(result.current.unreadCount).toBe(4));

    await advance(POLL_INTERVAL_MS);
    expect(service.getUnreadCount).toHaveBeenCalledTimes(2);

    await advance(POLL_INTERVAL_MS);
    expect(service.getUnreadCount).toHaveBeenCalledTimes(3);
  });

  it('stops asking while the tab is hidden and asks again when it comes back', async () => {
    renderHook(() => useNotifications());
    await settle();
    expect(service.getUnreadCount).toHaveBeenCalledTimes(1);

    act(() => setVisibility('hidden'));
    // Five minutes in the background: not one request.
    await advance(5 * POLL_INTERVAL_MS);
    expect(service.getUnreadCount).toHaveBeenCalledTimes(1);

    await act(async () => {
      setVisibility('visible');
      await Promise.resolve();
    });
    expect(service.getUnreadCount).toHaveBeenCalledTimes(2);
  });

  it('refetches at once when the window is focused', async () => {
    renderHook(() => useNotifications());
    await settle();
    expect(service.getUnreadCount).toHaveBeenCalledTimes(1);

    // Past the window that swallows the second of the two events one tab
    // switch produces.
    await advance(5000);
    expect(service.getUnreadCount).toHaveBeenCalledTimes(1);

    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await Promise.resolve();
    });
    expect(service.getUnreadCount).toHaveBeenCalledTimes(2);
  });

  it('counts focus and visibilitychange from one tab switch as one reason to ask', async () => {
    renderHook(() => useNotifications());
    await settle();
    expect(service.getUnreadCount).toHaveBeenCalledTimes(1);

    await advance(5000);
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      setVisibility('visible');
      await Promise.resolve();
    });

    expect(service.getUnreadCount).toHaveBeenCalledTimes(2);
  });

  it('backs off to five minutes after three failures in a row, and resets on success', async () => {
    service.getUnreadCount.mockRejectedValue(new Error('backend down'));
    renderHook(() => useNotifications());
    await settle();
    expect(service.getUnreadCount).toHaveBeenCalledTimes(1);

    await advance(POLL_INTERVAL_MS); // 2nd
    await advance(POLL_INTERVAL_MS); // 3rd
    expect(service.getUnreadCount).toHaveBeenCalledTimes(3);

    // The third failure has landed: a minute is no longer enough.
    await advance(POLL_INTERVAL_MS);
    expect(service.getUnreadCount).toHaveBeenCalledTimes(3);

    service.getUnreadCount.mockResolvedValue(2);
    await advance(BACKOFF_INTERVAL_MS - POLL_INTERVAL_MS);
    expect(service.getUnreadCount).toHaveBeenCalledTimes(4);

    // One answer and the rhythm is back to a minute.
    await advance(POLL_INTERVAL_MS);
    expect(service.getUnreadCount).toHaveBeenCalledTimes(5);
  });

  it('keeps the count at zero when the backend does not answer', async () => {
    service.getUnreadCount.mockRejectedValue(new Error('no backend yet'));
    const { result } = renderHook(() => useNotifications());
    await settle();

    // No error state on the badge: the user did not ask for this number.
    expect(result.current.unreadCount).toBe(0);
  });

  it('asks nothing at all while it is disabled', async () => {
    renderHook(() => useNotifications({ enabled: false }));
    await settle();
    await advance(3 * POLL_INTERVAL_MS);
    expect(service.getUnreadCount).not.toHaveBeenCalled();
  });

  it('fetches the list only when it is asked to, never on the timer', async () => {
    const { result } = renderHook(() => useNotifications());
    await settle();
    await advance(3 * POLL_INTERVAL_MS);
    expect(service.list).not.toHaveBeenCalled();

    service.list.mockResolvedValue([{ id: 1, title: 'A', readAt: null }]);
    await act(async () => {
      await result.current.loadList();
    });
    expect(service.list).toHaveBeenCalledTimes(1);
    expect(result.current.items).toHaveLength(1);
    expect(result.current.listState).toBe('ready');
  });

  it('puts a read mark back when the server refuses it', async () => {
    service.getUnreadCount.mockResolvedValue(1);
    service.list.mockResolvedValue([{ id: 7, title: 'A', readAt: null }]);
    service.markRead.mockRejectedValue(new Error('404'));

    const { result } = renderHook(() => useNotifications());
    await settle();
    await act(async () => {
      await result.current.loadList();
    });

    await act(async () => {
      await result.current.markRead({ id: 7, readAt: null });
    });

    expect(result.current.items[0].readAt).toBeNull();
    expect(result.current.unreadCount).toBe(1);
  });
});
