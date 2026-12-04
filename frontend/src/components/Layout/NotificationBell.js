import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, BarChart3, Bell, CheckCircle2, ClipboardList, Inbox, Settings } from 'lucide-react';
import useNotifications from '../../hooks/useNotifications';

/** Localise the panel chrome and seeded monitoring alerts, and render user-written notification content as supplied. The blue count reflects unread items, and the portal puts the panel above editor popovers and below dialogs. */

/** The distance between the trigger and the panel, in pixels. */
/** Only seeded monitoring alert keys receive translation. */
const PLATFORM_KEY = /^monitoring\.([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+)$/;

const GAP = 8;

/** One glyph per category. The bell is the answer for anything we do not know. */
const CATEGORY_ICONS = {
  APPROVAL: CheckCircle2,
  TASK: ClipboardList,
  RESULT: BarChart3,
  SYSTEM: Settings
};

/** The English wording of the categories, used as the default in the `t` call. */
const CATEGORY_DEFAULTS = {
  APPROVAL: 'Approval',
  TASK: 'Task',
  RESULT: 'Result',
  SYSTEM: 'System'
};

/** The English wording of the severities, used as the default in the `t` call. */
const SEVERITY_DEFAULTS = {
  INFO: 'Info',
  WARNING: 'Warning',
  CRITICAL: 'Critical'
};

/** Reuse the shared badge tones, which support light and dark mode and meet contrast requirements. */
const SEVERITY_TONES = {
  INFO: { circle: 'bg-blue-100 text-blue-700', pill: 'badge-info' },
  WARNING: { circle: 'bg-amber-100 text-amber-800', pill: 'badge-warning' },
  CRITICAL: { circle: 'bg-red-100 text-red-700', pill: 'badge-danger' }
};

const NEUTRAL_TONE = { circle: 'bg-gray-100 text-gray-700', pill: 'badge-neutral' };

/** Allow only local paths with exactly one leading slash. This protects navigation even when a stored notification contains an invalid address. */
export const isInAppLink = link => {
  if (typeof link !== 'string') return false;
  const value = link.trim();
  if (!value.startsWith('/')) return false;
  if (value.startsWith('//')) return false;
  if (value.includes('://')) return false;
  return true;
};

/** Use Intl.RelativeTimeFormat for ages of at least one minute. The timestamp contract omits the zone, so the browser interprets it as local time. */
export const describeAge = (isoString, now = Date.now()) => {
  const stamp = Date.parse(isoString);
  if (!Number.isFinite(stamp)) return null;
  // A clock that is slightly ahead must not produce "in 3 seconds".
  const seconds = Math.max(0, Math.floor((now - stamp) / 1000));
  if (seconds < 60) return null;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return { value: -minutes, unit: 'minute' };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { value: -hours, unit: 'hour' };
  return { value: -Math.floor(hours / 24), unit: 'day' };
};

const NotificationBell = ({ enabled = true }) => {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation(['translation', 'common', 'core']);
  const { unreadCount, items, listState, loadList, markRead } = useNotifications({ enabled });

  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);

  const triggerRef = useRef(null);
  const panelRef = useRef(null);

  const id = useId();
  const triggerId = `notification-bell-${id}`;
  const panelId = `notification-panel-${id}`;

  const close = useCallback(returnFocus => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  // Opening fetches the list. The list is never polled - see the hook.
  const toggle = useCallback(() => {
    setOpen(prev => {
      if (!prev) loadList();
      return !prev;
    });
  }, [loadList]);

  /*
   * The panel hangs off the body, so it has to be told where its trigger is.
   * Measured after the layout rather than during the click: at click time the
   * panel is not on screen yet.
   */
  const measure = useCallback(() => {
    const box = triggerRef.current?.getBoundingClientRect();
    if (!box) return;
    setPosition({ top: box.bottom + GAP, right: Math.max(0, window.innerWidth - box.right) });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    measure();
  }, [open, measure]);

  // A click anywhere outside closes, without taking the focus off whatever was clicked.
  useEffect(() => {
    if (!open) return;
    const outside = event => {
      const target = event.target;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      close(false);
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('touchstart', outside);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('touchstart', outside);
    };
  }, [open, close]);

  // The trigger is positioned against the window; if the window moves, so must the panel.
  useEffect(() => {
    if (!open) return;
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, measure]);

  const onPanelKeyDown = event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    }
  };

  /**
   * A click on a row: mark it read, and go where it points.
   *
   * Navigation goes through the router, never `window.location`: the address is
   * a path inside this application, the session and the loaded translations stay
   * where they are, and a full page load for an in-app jump is exactly the
   * "slow bell" people stop using.
   */
  const activate = notification => {
    markRead(notification);
    if (isInAppLink(notification?.link)) {
      close(false);
      navigate(notification.link.trim());
    }
  };

  const categoryLabel = category => t(`app.notification.category.${category}`, CATEGORY_DEFAULTS[category] ?? category ?? '');

  /**
   * The text of a platform notification in the viewer's language: its key, with the stored English wording as the
   * default and the stored values for the placeholders. Without a key, the stored text as it is.
   */
  const platformText = (key, stored, params) => {
    const match = typeof key === 'string' ? PLATFORM_KEY.exec(key) : null;
    if (!match) return stored;
    const values = params && typeof params === 'object' && !Array.isArray(params) ? params : {};
    return t(`monitoring.${match[1]}`, stored ?? '', values);
  };

  const severityLabel = severity => t(`app.notification.severity.${severity}`, SEVERITY_DEFAULTS[severity] ?? severity ?? '');

  const ageLabel = createdAt => {
    const age = describeAge(createdAt);
    if (!age) return t('app.notification.justNow', 'Just now');
    try {
      const formatter = new Intl.RelativeTimeFormat(i18n.language || 'en', { numeric: 'auto' });
      return formatter.format(age.value, age.unit);
    } catch {
      // No Intl data for this language: the number still says more than nothing.
      return `${Math.abs(age.value)} ${age.unit}`;
    }
  };

  const hasUnread = Number.isFinite(unreadCount) && unreadCount > 0;
  const bellLabel = hasUnread
    ? t('app.notification.bellUnread', 'Notifications, {{count}} unread', { count: unreadCount })
    : t('app.notification.bell', 'Notifications');

  /*
   * The badge carries a background, so it carries its own text colour.
   * White on blue-700 is 6.70:1, and blue-950 on blue-300 is
   * 8.15:1 - the same pair the account menu beside it already uses.
   */
  const badgeTone = 'bg-blue-700 text-white dark:bg-blue-300 dark:text-blue-950';

  const rows = () => {
    if (listState === 'loading') {
      return (
        <p className="p-4 text-sm text-gray-600 dark:text-gray-300" data-testid="notification-loading">
          {t('app.loading', 'Loading...')}
        </p>
      );
    }

    if (listState === 'error') {
      return (
        <div className="p-4 text-center" data-testid="notification-error">
          <AlertTriangle size={20} className="mx-auto text-amber-700" aria-hidden="true" />
          <p className="mt-2 text-sm text-gray-700 dark:text-gray-200">{t('app.notification.loadFailed', 'The notifications could not be loaded.')}</p>
          <button type="button" className="btn-link mt-2" onClick={() => loadList()}>
            {t('app.notification.retry', 'Try again')}
          </button>
        </div>
      );
    }

    if (items.length === 0) {
      return (
        <div className="p-6 text-center" data-testid="notification-empty">
          <Inbox size={24} className="mx-auto text-gray-500" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-gray-800 dark:text-gray-100">{t('app.notification.empty', 'No notifications')}</p>
          <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">{t('app.notification.emptyHint', 'Messages from workflows appear here.')}</p>
        </div>
      );
    }

    return items.map(item => {
      const title = platformText(item.titleKey, item.title, item.params);
      const text = platformText(item.textKey, item.text, item.params);
      const Glyph = CATEGORY_ICONS[item.category] ?? Bell;
      const tone = SEVERITY_TONES[item.severity] ?? NEUTRAL_TONE;
      const unread = !item.readAt;
      const linkable = isInAppLink(item.link);

      return (
        <button
          key={item.id}
          type="button"
          data-testid={`notification-row-${item.id}`}
          data-unread={unread ? 'true' : 'false'}
          onClick={() => activate(item)}
          className={[
            'w-full text-left p-3 flex items-start gap-3 border-b border-gray-200 dark:border-gray-700',
            'hover:bg-gray-50 dark:hover:bg-gray-700',
            'focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px]',
            'focus-visible:outline-blue-600 dark:focus-visible:outline-blue-300',
            unread ? 'border-l-2 border-l-blue-700' : 'border-l-2 border-l-transparent',
            // A row that goes nowhere still marks itself read, but it must not
            // promise a jump it cannot make.
            linkable ? 'cursor-pointer' : 'cursor-default'
          ].join(' ')}
        >
          <span className={`flex-shrink-0 h-8 w-8 rounded-full flex items-center justify-center ${tone.circle}`} aria-hidden="true">
            <Glyph size={14} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-start justify-between gap-2">
              {/* Content, exactly as the author typed it - never through t() (platform keys aside, see above). */}
              <span className={unread ? 'text-sm font-semibold text-gray-900 dark:text-gray-100' : 'text-sm font-medium text-gray-700 dark:text-gray-200'}>
                {title}
              </span>
              <span className={`flex-shrink-0 badge ${tone.pill}`}>{severityLabel(item.severity)}</span>
            </span>
            {text && (
              /* Content as well. */
              <span className="mt-1 block text-xs text-gray-600 dark:text-gray-300">{text}</span>
            )}
            <span className="mt-1 block text-xs text-gray-600 dark:text-gray-300">
              {categoryLabel(item.category)}
              {' · '}
              {ageLabel(item.createdAt)}
            </span>
          </span>
        </button>
      );
    });
  };

  const panel = (
    <div
      ref={panelRef}
      id={panelId}
      role="dialog"
      aria-labelledby={`${panelId}-title`}
      data-testid="notification-panel"
      onKeyDown={onPanelKeyDown}
      className="fixed w-80 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden"
      /* Only the placement, and only in numbers the layout provides - no colour,
         so the house rule about backgrounds has nothing to guard here. */
      style={{ top: position?.top ?? 0, right: position?.right ?? 0, zIndex: 1200 }}
    >
      <div className="p-3 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
        <h3 id={`${panelId}-title`} className="font-medium text-gray-800 dark:text-gray-100">
          {t('app.notification.panelTitle', 'Notifications')}
        </h3>
        {hasUnread && (
          <span className="badge badge-info" data-testid="notification-unread-summary">
            {t('app.notification.unreadCount', '{{count}} unread', { count: unreadCount })}
          </span>
        )}
      </div>
      <div className="max-h-80 overflow-y-auto">{rows()}</div>
    </div>
  );

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={bellLabel}
        title={bellLabel}
        data-testid="notification-bell"
        onClick={toggle}
        className={[
          'p-1.5 rounded relative hover:bg-gray-100 dark:hover:bg-gray-700',
          'focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2',
          'focus-visible:outline-blue-600 dark:focus-visible:outline-blue-300'
        ].join(' ')}
      >
        <Bell size={18} className="text-gray-600 dark:text-gray-200" />
        {hasUnread ? (
          <span
            data-testid="notification-badge"
            data-count={unreadCount}
            aria-hidden="true"
            className={[
              'absolute -top-1 -right-1 min-w-[1.1rem] h-[1.1rem] px-1 rounded-full',
              'text-[11px] font-semibold leading-[1.1rem] text-center',
              badgeTone
            ].join(' ')}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </button>
      {open && typeof document !== 'undefined' && createPortal(panel, document.body)}
    </div>
  );
};

export default NotificationBell;
