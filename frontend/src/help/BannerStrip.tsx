import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Info, Wrench, X } from 'lucide-react';
import { useCurrentLocation } from '../hooks/useCurrentLocation';
import { useHelpApi, uiLanguage, type ActiveBanner, type BannerKind } from './api';

const POLL_MS = 60000;
const VISIBLE = 3;

/**
 * The end of a maintenance window in the reader's own clock: only the time when it ends today ("until 18:30"). A window
 * ending on another day says which.
 */
export function untilLabel(endsAt: string, language: string, now = new Date()): string {
  const end = new Date(endsAt);
  if (Number.isNaN(end.getTime())) return '';
  const time = new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit' }).format(end);
  if (end.toDateString() === now.toDateString()) return time;
  const day = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short' }).format(end);
  return `${day}, ${time}`;
}

/*
 * Three kinds, three weights. Maintenance is the one that cannot be missed and
 * cannot be closed, so it is the only solid band; a warning is a tint of the
 * one warning colour; information stays on the surface with the accent only
 * in its icon.
 */
const LOOK: Record<BannerKind, { icon: typeof Info; band: string; iconTone: string; title: string; text: string; control: string }> = {
  MAINTENANCE: {
    icon: Wrench,
    band: 'bg-red-600 text-white border-red-700',
    iconTone: 'text-white', title: 'text-white', text: 'text-white',
    control: 'text-white hover:bg-red-700',
  },
  WARNING: {
    icon: AlertTriangle,
    band: 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-900/30 dark:text-amber-100 dark:border-amber-800',
    iconTone: 'text-amber-700 dark:text-amber-300', title: 'text-amber-900 dark:text-amber-100', text: 'text-amber-900 dark:text-amber-100',
    control: 'text-amber-900 hover:bg-amber-100 dark:text-amber-100 dark:hover:bg-amber-800/40',
  },
  INFO: {
    icon: Info,
    band: 'bg-white text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:border-gray-700',
    iconTone: 'text-blue-600 dark:text-blue-300', title: 'text-gray-900 dark:text-gray-100', text: 'text-gray-700 dark:text-gray-200',
    control: 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700',
  },
};

export function BannerRow({ banner, onDismiss, language, extra = null }: {
  banner: Pick<ActiveBanner, 'kind' | 'dismissible' | 'title' | 'message' | 'linkUrl' | 'endsAt'> & { uuid?: string };
  onDismiss?: () => void; language: string; extra?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const look = LOOK[banner.kind] || LOOK.INFO;
  const Icon = look.icon;
  const maintenance = banner.kind === 'MAINTENANCE';
  const closable = banner.dismissible && !maintenance && onDismiss;
  const until = maintenance && banner.endsAt ? untilLabel(banner.endsAt, language) : '';
  const link = banner.linkUrl || '';
  const linkClass = `underline underline-offset-2 whitespace-nowrap font-medium ${look.title}`;
  const linkLabel = t('banner.more', { defaultValue: 'Learn more' });
  return (
    <div role={banner.kind === 'INFO' ? 'status' : 'alert'} data-kind={banner.kind}
         className={`flex items-center gap-3 border-b px-4 py-2 text-sm ${look.band}`}>
      <Icon size={16} aria-hidden="true" className={`flex-shrink-0 ${look.iconTone}`} />
      <p className="flex-1 min-w-0 truncate" title={banner.message ? `${banner.title} - ${banner.message}` : banner.title}>
        <strong className={`font-semibold ${look.title}`}>{banner.title}</strong>
        {banner.message && <span className={`ml-2 ${look.text}`}>{banner.message}</span>}
      </p>
      {until && (
        <span className={`whitespace-nowrap tabular-nums ${look.text}`}>
          {t('banner.until', { defaultValue: 'until {{time}}', time: until })}
        </span>
      )}
      {link && (/^https:\/\//i.test(link)
        ? <a href={link} target="_blank" rel="noopener noreferrer" className={linkClass}>{linkLabel}</a>
        : <Link to={link} className={linkClass}>{linkLabel}</Link>)}
      {extra}
      {closable && (
        <button type="button" onClick={onDismiss} className={`flex-shrink-0 rounded p-1 ${look.control}`}
                aria-label={t('banner.dismiss', { defaultValue: 'Dismiss' })} title={t('banner.dismiss', { defaultValue: 'Dismiss' })}>
          <X size={14} />
        </button>
      )}
    </div>
  );
}

/**
 * Banners an administrator switched on, directly above the header.
 *
 * <p>Asked for when the shell opens, when the user moves into another app
 * (banners can be meant for one app) and once a minute - but only while the
 * tab is visible: a background tab polling all night is load for nobody.
 */
export default function BannerStrip() {
  const { t, i18n } = useTranslation();
  const language = uiLanguage(i18n.language);
  const api = useHelpApi();
  const { applicationId } = useCurrentLocation();
  const [banners, setBanners] = useState<ActiveBanner[]>([]);
  const [expanded, setExpanded] = useState(false);
  const hidden = useRef(new Set<string>());

  const load = useCallback(() => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return undefined;
    let active = true;
    api.activeBanners(language, applicationId)
      .then((list) => { if (active) setBanners(list.filter((b) => !hidden.current.has(b.uuid))); })
      .catch(() => { /* a banner outage must never block the shell */ });
    return () => { active = false; };
  }, [api, language, applicationId]);

  useEffect(() => {
    let cancel = load();
    const timer = setInterval(() => { cancel?.(); cancel = load(); }, POLL_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') { cancel?.(); cancel = load(); } };
    document.addEventListener('visibilitychange', onVisible);
    return () => { cancel?.(); clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [load]);

  const dismiss = (banner: ActiveBanner) => {
    hidden.current.add(banner.uuid);
    setBanners((list) => list.filter((b) => b.uuid !== banner.uuid));
    api.dismissBanner(banner.uuid).catch(() => {
      // Not stored - it comes back with the next poll rather than vanishing for this tab only.
      hidden.current.delete(banner.uuid);
    });
  };

  if (!banners.length) return null;
  const shown = expanded ? banners : banners.slice(0, VISIBLE);
  const more = banners.length - shown.length;
  return (
    <div data-testid="banner-strip">
      {shown.map((banner, index) => (
        <BannerRow
          key={banner.uuid}
          banner={banner}
          language={language}
          onDismiss={() => dismiss(banner)}
          extra={index === shown.length - 1 && (more > 0 || expanded) && banners.length > VISIBLE ? (
            <button type="button" onClick={() => setExpanded((e) => !e)} aria-expanded={expanded}
                    className="whitespace-nowrap text-xs font-medium underline underline-offset-2">
              {expanded ? t('banner.fewer', { defaultValue: 'Show fewer' }) : t('banner.moreCount', { defaultValue: '+{{count}} more', count: more })}
            </button>
          ) : null}
        />
      ))}
    </div>
  );
}
