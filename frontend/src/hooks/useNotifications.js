import { useCallback, useEffect, useRef, useState } from 'react';
import notificationService, { DEFAULT_LIMIT } from '../services/notificationService';
import { devLog } from '../utils/logger';

/**
 * The poll behind the bell: the unread count every 60 s (the list only when the panel opens), at once on focus, never while hidden.
 * Three failures in a row back off to five minutes so restarting backends are not hit by every browser at once.
 */

/** The resting interval. */
export const POLL_INTERVAL_MS = 60_000;
/** What the interval becomes once the backend has stopped answering. */
export const BACKOFF_INTERVAL_MS = 5 * 60_000;
/** How many failures in a row it takes. Two can be one deploy; three is a state. */
export const FAILURES_BEFORE_BACKOFF = 3;
/**
 * Coming back to a tab fires `focus` AND `visibilitychange` - two events for one
 * human action. This is the window in which the second one is not a new reason
 * to ask.
 */
export const MIN_GAP_MS = 2000;

const isVisible = () =>
  typeof document === 'undefined' || document.visibilityState !== 'hidden';

/**
 * @param {{ enabled?: boolean, limit?: number }} options
 *   `enabled` false keeps the hook completely silent - nothing is fetched and no
 *   timer runs. The bell on a page without a signed-in user would otherwise
 *   collect 401s until the backoff swallowed them.
 */
export default function useNotifications({ enabled = true, limit = DEFAULT_LIMIT } = {}) {
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState([]);
  /** idle | loading | ready | error - what the panel draws. */
  const [listState, setListState] = useState('idle');

  const timer = useRef(null);
  const failures = useRef(0);
  const countInFlight = useRef(false);
  const lastAttemptAt = useRef(0);
  const alive = useRef(true);
  /*
   * The timer calls the count, and the count schedules the next timer. Holding
   * the current function in a ref breaks that circle without either of them
   * having to be rebuilt on every render.
   */
  const runCount = useRef(() => {});

  const clearTimer = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const schedule = useCallback(() => {
    clearTimer();
    if (!enabled) return;
    // Rule 3: a hidden tab schedules nothing. Becoming visible starts it again.
    if (!isVisible()) return;
    const delay = failures.current >= FAILURES_BEFORE_BACKOFF
      ? BACKOFF_INTERVAL_MS
      : POLL_INTERVAL_MS;
    timer.current = setTimeout(() => runCount.current(), delay);
  }, [clearTimer, enabled]);

  const refreshCount = useCallback(async () => {
    if (!enabled) return;
    if (countInFlight.current) return;

    const now = Date.now();
    if (now - lastAttemptAt.current < MIN_GAP_MS) {
      // Too soon: not a new request, but still a reason to sit on a fresh timer.
      schedule();
      return;
    }
    lastAttemptAt.current = now;
    countInFlight.current = true;

    try {
      const count = await notificationService.getUnreadCount();
      if (!alive.current) return;
      failures.current = 0;
      setUnreadCount(count);
    } catch (error) {
      failures.current += 1;
      /*
       * Deliberately no error toast and no error badge: the user did not ask for this number and cannot act on its
       * absence. The failure goes to the log only.
       */
      devLog(
        `Unread notification count failed (${failures.current} in a row)`,
        error?.response?.status ?? error?.message
      );
    } finally {
      countInFlight.current = false;
      if (alive.current) schedule();
    }
  }, [enabled, schedule]);

  // Keep the ref pointing at the current closure; the timer reads it when it fires.
  useEffect(() => {
    runCount.current = refreshCount;
  });

  useEffect(() => {
    alive.current = true;
    if (!enabled) {
      clearTimer();
      return () => {
        alive.current = false;
      };
    }

    refreshCount();

    const onVisibility = () => {
      if (isVisible()) refreshCount(); // rule 2
      else clearTimer();               // rule 3
    };
    const onFocus = () => refreshCount(); // rule 2

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);

    return () => {
      alive.current = false;
      clearTimer();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
    };
  }, [enabled, refreshCount, clearTimer]);

  /** The list. Called when the panel opens - never from the timer. */
  const loadList = useCallback(async () => {
    if (!enabled) return;
    setListState('loading');
    try {
      const rows = await notificationService.list(limit);
      if (!alive.current) return;
      setItems(rows);
      setListState('ready');
    } catch (error) {
      if (!alive.current) return;
      /*
       * The list DOES get an error state, unlike the count: here the user
       * deliberately opened the panel and an empty panel would tell them "you
       * have nothing", which is a different and wrong statement.
       */
      setItems([]);
      setListState('error');
      devLog('Notification list failed', error?.response?.status ?? error?.message);
    }
  }, [enabled, limit]);

  /**
   * Mark one row read. Takes the whole notification, not just the id: whether it
   * WAS unread decides the badge, and reading that off state would be a race
   * against the click.
   */
  const markRead = useCallback(async (notification) => {
    if (!notification || notification.readAt) return;
    const id = notification.id;
    const stamp = new Date().toISOString();

    // Optimistic: the row the user just clicked has to change under the finger.
    setItems(prev => prev.map(row => (row.id === id ? { ...row, readAt: stamp } : row)));
    setUnreadCount(prev => Math.max(0, prev - 1));

    try {
      await notificationService.markRead(id);
    } catch (error) {
      // Put it back rather than leave a read mark the server never accepted.
      setItems(prev => prev.map(row => (row.id === id ? { ...row, readAt: null } : row)));
      setUnreadCount(prev => prev + 1);
      devLog('Marking a notification read failed', error?.response?.status ?? error?.message);
    }
  }, []);

  return { unreadCount, items, listState, loadList, markRead, refreshCount };
}
