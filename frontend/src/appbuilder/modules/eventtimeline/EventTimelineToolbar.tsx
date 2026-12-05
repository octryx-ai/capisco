import React from 'react';
import { Maximize2, Minimize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { RangePicker } from '../../viz/RangePicker';
import { TitleIcon } from '../../components/common/TitleIcon';
import { localDate, startOfLocalDate } from './timeScale';
import type { TFunc } from '../../../utils/translateFunction';
import type { VizTheme } from '../../viz/theme';
import type { AxisModel } from './views/types';

type EventTimelineToolbarProps = {
  t: TFunc;
  theme: VizTheme;
  styled: boolean;
  title: string;
  titleIcon?: string;
  titleIconColor?: string;
  showRange: boolean;
  lo: number;
  hi: number;
  axis: AxisModel;
  rangeAnchor: number;
  rangeDate: Intl.DateTimeFormat;
  timeZone: string;
  writeRange: (from: number, to: number) => void;
  zoomable: boolean;
  zoomBy: (factor: number) => void;
  setUserDomain: (domain: [number, number] | null) => void;
  setHidden: (hidden: ReadonlySet<string>) => void;
  setSelected: (id: string | null) => void;
  fullscreen: boolean;
  setFullscreen: React.Dispatch<React.SetStateAction<boolean>>;
};

/** The head row of the event timeline: title, range control, zoom, reset and full screen. */
export function EventTimelineToolbar({
  t,
  theme,
  styled,
  title,
  titleIcon,
  titleIconColor,
  showRange,
  lo,
  hi,
  axis,
  rangeAnchor,
  rangeDate,
  timeZone,
  writeRange,
  zoomable,
  zoomBy,
  setUserDomain,
  setHidden,
  setSelected,
  fullscreen,
  setFullscreen
}: EventTimelineToolbarProps) {
  const iconButton: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 28,
    height: 28,
    border: `1px solid ${theme.grid}`,
    borderRadius: 'var(--apb-radius-sm)',
    background: 'transparent',
    color: theme.ink.secondary,
    cursor: 'pointer'
  };
  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: styled ? 8 : 6 }}>
        <div style={{ flex: '1 1 160px', minWidth: 0, display: 'flex', alignItems: 'center', gap: 6, fontSize: styled ? 16 : 14, fontWeight: 600 }}>
          <TitleIcon name={titleIcon} color={titleIconColor || theme.ink.primary} size={14} />
          <span style={{ overflowWrap: 'anywhere' }}>{title || t('widget.eventtimeline.title', { defaultValue: 'Timeline' })}</span>
        </div>
        {showRange && (
          <RangePicker
            theme={theme}
            from={lo}
            to={hi}
            anchor={rangeAnchor}
            onChange={writeRange}
            formatDate={ms => rangeDate.format(ms)}
            toInput={ms => localDate(ms, timeZone)}
            fromInput={(text, end) => startOfLocalDate(text, timeZone, end ? 1 : 0)}
          />
        )}
        <div style={{ display: 'flex', gap: 4 }}>
          {zoomable && (
            <>
              <button
                type="button"
                style={iconButton}
                onClick={() => zoomBy(0.6)}
                title={t('widget.eventtimeline.zoomInTip', { defaultValue: 'Zoom in - also Ctrl + wheel or two fingers' })}
                aria-label={t('widget.eventtimeline.zoomIn', { defaultValue: 'Zoom in' })}
              >
                <ZoomIn size={14} />
              </button>
              <button
                type="button"
                style={iconButton}
                onClick={() => zoomBy(1 / 0.6)}
                title={t('widget.eventtimeline.zoomOutTip', { defaultValue: 'Zoom out - drag the axis to move along it' })}
                aria-label={t('widget.eventtimeline.zoomOut', { defaultValue: 'Zoom out' })}
              >
                <ZoomOut size={14} />
              </button>
            </>
          )}
          <button
            type="button"
            style={iconButton}
            onClick={() => {
              setUserDomain(null);
              setHidden(new Set());
              setSelected(null);
            }}
            title={t('widget.eventtimeline.reset', { defaultValue: 'Reset the view' })}
            aria-label={t('widget.eventtimeline.reset', { defaultValue: 'Reset the view' })}
          >
            <RotateCcw size={14} />
          </button>
          <button
            type="button"
            style={iconButton}
            onClick={() => setFullscreen(v => !v)}
            aria-pressed={fullscreen}
            title={
              fullscreen
                ? t('widget.eventtimeline.exitFullscreen', { defaultValue: 'Exit full screen' })
                : t('widget.eventtimeline.fullscreen', { defaultValue: 'Full screen' })
            }
            aria-label={
              fullscreen
                ? t('widget.eventtimeline.exitFullscreen', { defaultValue: 'Exit full screen' })
                : t('widget.eventtimeline.fullscreen', { defaultValue: 'Full screen' })
            }
          >
            {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>
      </div>
    </>
  );
}
