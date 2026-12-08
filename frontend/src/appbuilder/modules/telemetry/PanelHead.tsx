import React from 'react';
import { useTranslation } from 'react-i18next';
import { Maximize2, Pause, Play, RefreshCw } from 'lucide-react';
import { RANGES } from './logModel';
import type { TimeWindow } from './useTimeWindow';

interface Props {
  title?: string;
  tw: TimeWindow;
  loading?: boolean;
  onReload: () => void;
  children?: React.ReactNode;
}

/** Opens the panel around the button on the whole screen (Escape returns). */
export const viewLarge = (button: HTMLElement) => {
  const panel = button.closest('.apb-tel-panel') as HTMLElement | null;
  if (!panel) return;
  if (document.fullscreenElement) void document.exitFullscreen?.();
  else void panel.requestFullscreen?.().catch(() => undefined);
};

/**
 * A panel's head: title, then its own range and live switch when the page has no time range of its own, reload and
 * "view large". On a page with a time range the panel follows it and shows no range of its own.
 */
export const PanelHead: React.FC<Props> = ({ title, tw, loading, onReload, children }) => {
  const { t } = useTranslation();
  const rangeKey = typeof tw.local === 'string' ? tw.local : 'custom';
  return (
    <div className="apb-tel-head">
      {title ? <h3 className="apb-tel-title">{title}</h3> : <span />}
      <div className="apb-tel-head-tools">
        {loading && <span className="apb-tel-spin" role="status" aria-label={t('widget.telemetry.loading', { defaultValue: 'Loading…' })} />}
        {children}
        {!tw.follows && (
          <>
            <select className="apb-tel-select" value={rangeKey} onChange={(e) => tw.setLocal(e.target.value)}
              aria-label={t('widget.telemetry.range', { defaultValue: 'Time range' })}>
              {RANGES.map((r) => <option key={r.key} value={r.key}>{t(`widget.telemetry.range${r.key}`, { defaultValue: r.label })}</option>)}
              {rangeKey === 'custom' && <option value="custom">{t('widget.telemetry.rangeCustom', { defaultValue: 'Selected range' })}</option>}
            </select>
            <button type="button" className={`apb-tel-icon${tw.localLive ? ' is-on' : ''}`} aria-pressed={tw.localLive} disabled={!tw.relative}
              onClick={() => tw.setLocalLive(!tw.localLive)}
              title={tw.localLive ? t('widget.telemetry.pause', { defaultValue: 'Pause' }) : t('widget.telemetry.liveHint', { defaultValue: 'Reload every few seconds' })}>
              {tw.localLive ? <Pause size={13} /> : <Play size={13} />}
            </button>
          </>
        )}
        <button type="button" className="apb-tel-icon" onClick={onReload} title={t('widget.telemetry.reload', { defaultValue: 'Reload' })}
          aria-label={t('widget.telemetry.reload', { defaultValue: 'Reload' })}><RefreshCw size={13} /></button>
        <button type="button" className="apb-tel-icon" onClick={(e) => viewLarge(e.currentTarget)}
          title={t('widget.telemetry.viewLarge', { defaultValue: 'View large' })} aria-label={t('widget.telemetry.viewLarge', { defaultValue: 'View large' })}>
          <Maximize2 size={13} />
        </button>
      </div>
    </div>
  );
};
