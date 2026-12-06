import { useBoxWidth } from './useTimelineWidth';
import { SAMPLE_ROWS } from './eventTimelineSampleRows';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { useVizTheme, textWidth, MARKS, toNumber } from '../../viz';
import { resolveI18n } from '../../utils/textResolve';
import { useMappingItems } from '../../services/mappingListCache';
import { announceSelection } from '../../utils/selection';
import { setPageParam } from '../../utils/pageParams';
import { internalPageLink } from '../../utils/pageLink';
import { followInWindow } from '../../utils/pageWindow';
import { useOptionalNavigate } from '../../hooks/useOptionalNavigate';
import { useIconLibraryVersion } from '../../icons/iconLibrary';
import { useTimelineRows } from './useTimelineRows';
import { asBool, LabelFormat, parseColorMap, parseMarkers, parseTooltipFields, toEvents } from './eventModel';
import { Pin } from './labelLayout';
import { chooseStep, majorStep, MINUTE, safeTimeZone, timeTicks, zoomDomain } from './timeScale';
import { minimapExtent, timelineStyleName } from './styleModel';
import { statusTone, TL_FONT, neutralInk } from './look/tokens';
import { CLASSIC, ClassicView } from './views/ClassicView';
import { LanesView } from './views/LanesView';
import { TrackView } from './views/TrackView';
import { CardView } from './views/CardView';
import { Minimap } from './views/Minimap';
import { CARD, LANES, TRACK } from './views/layouts';
import type { HoverTarget, StyledEvent, ViewProps } from './views/types';
import { dateLocale } from '../../../utils/intlLocale';
import { EventTimelineNotes, EventTimelineTooltip, EventTimelineTooltipBox } from './EventTimelineTooltip';
import { useTimelinePanZoom } from './useTimelinePanZoom';
import { useTimelineStyleLayout } from './useTimelineStyleLayout';
import { useTimelineLooks } from './useTimelineLooks';
import { useTimelineDomain } from './useTimelineDomain';
import { useTimelineMarkers } from './useTimelineMarkers';
import { CategorySwatch } from './EventTimelineLegend';

import { EventTimelineLegend, toneChipsMode } from './EventTimelineLegend';
import { EventTimelineToolbar } from './EventTimelineToolbar';
/**
 * Event timeline: events of one record on a horizontal time axis. Four drawings (timelineStyle, see
 * styleModel.ts): classic pins with boxed labels (the default for existing pages), lanes (swim lane per
 * category, shape markers sized by amount, density strip), track (line icons on one track, pills above and
 * below, minimap) and card (event cards on hairlines).
 */

const parseLink = (raw: unknown) => {
  if (!raw) return null;
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
};

export const EventTimelineComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t, i18n } = useTranslation();
  const theme = useVizTheme();
  const navigate = useOptionalNavigate();
  const iconVersion = useIconLibraryVersion();
  const p = component.properties || {};

  const style = timelineStyleName(p.timelineStyle);
  const styled = style !== 'classic';
  const timeZone = safeTimeZone(p.timeZone);
  const locale = String(p.locale || '').trim() || dateLocale(i18n?.language);
  const timeField = String(p.timeField || 'event_time');
  const labelField = String(p.labelField ?? 'amount');
  const colorField = String(p.colorField ?? 'status');
  const labelFormat = (['text', 'number', 'currency', 'compact', 'datetime'].includes(p.labelFormat) ? p.labelFormat : 'text') as LabelFormat;
  const maxRows = Math.max(1, Math.min(20, parseInt(String(p.maxLabelRows || '6'), 10) || 6));
  const zoomable = asBool(p.zoom, true);
  const showRange = asBool(p.showRangeControl, true);
  const clickAction = String(p.clickAction || 'select');
  const link = useMemo(() => parseLink(p.link), [p.link]);

  const { rows, loading, error, sample, truncated } = useTimelineRows(component, editMode, SAMPLE_ROWS);
  const listItems = useMappingItems(String(p.colorListId || ''));
  const inline = useMemo(() => parseColorMap(p.colors), [p.colors]);
  const iconMap = useMemo(() => parseColorMap(p.iconMap), [p.iconMap]);
  const markersDef = useMemo(() => parseMarkers(p.markers), [p.markers]);
  const tooltipFields = useMemo(() => parseTooltipFields(p.tooltipFields), [p.tooltipFields]);
  // Fields of the styled views (the editor preview names its own sample columns)
  const iconField = sample ? 'channel' : String(p.iconField || '');
  const subtitleField = sample ? 'site' : String(p.subtitleField || '');
  const countryField = sample ? 'country' : String(p.countryField || '');
  const laneField = sample ? 'status' : String(p.laneField || '') || colorField;
  const sizeField = sample ? 'amount' : String(p.sizeField || '') || labelField;

  const labelOptions = useMemo(
    () => ({
      format: labelFormat,
      decimals: p.decimals === '' || p.decimals === undefined ? undefined : Number(p.decimals),
      currency: sample ? 'USD' : p.currency,
      currencyField: p.currencyField,
      locale
    }),
    [labelFormat, p.decimals, p.currency, p.currencyField, locale, sample]
  );
  const model = useMemo(
    () =>
      toEvents(
        rows,
        {
          time: sample ? 'event_time' : timeField,
          label: sample ? 'amount' : labelField || undefined,
          category: sample ? 'status' : colorField || undefined,
          id: p.idField || undefined
        },
        sample ? { ...labelOptions, format: 'currency' } : labelOptions
      ),
    [rows, sample, timeField, labelField, colorField, p.idField, labelOptions]
  );

  const { categories, colors, colorOf, lookOf } = useTimelineLooks(model.events, inline, listItems, theme);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());

  const { params, setUserDomain, lo, hi, domainRef, writeRange, rangeAnchor, rangeDate } = useTimelineDomain({
    p,
    events: model.events,
    timeZone,
    locale,
    editMode
  });

  // ------------------------------------------------------------------ geometry
  const box = useBoxWidth();
  const [fullscreen, setFullscreen] = useState(false);
  const inset =
    style === 'classic'
      ? { l: CLASSIC.PAD_X, r: CLASSIC.PAD_X }
      : style === 'lanes'
        ? { l: LANES.gutter, r: LANES.padRight }
        : style === 'track'
          ? { l: TRACK.padX, r: TRACK.padX }
          : { l: CARD.padX, r: CARD.padX };
  const plotLeft = inset.l;
  const plotW = Math.max(0, box.width - inset.l - inset.r);
  const toX = useCallback((time: number) => plotLeft + ((time - lo) / (hi - lo || 1)) * plotW, [lo, hi, plotW, plotLeft]);
  const timeAt = useCallback(
    (clientX: number) => {
      const rect = box.node?.getBoundingClientRect();
      const x = rect ? clientX - rect.left : 0;
      return lo + ((x - plotLeft) / (plotW || 1)) * (hi - lo);
    },
    [box.node, lo, hi, plotW, plotLeft]
  );

  const step = useMemo(() => chooseStep(hi - lo, plotW || 600, 52), [hi, lo, plotW]);
  const major = majorStep(step);
  const ticks = useMemo(() => timeTicks(lo, hi, step, timeZone), [lo, hi, step, timeZone]);
  const bands = useMemo(() => {
    const starts = timeTicks(lo - major.approx * 1.2, hi, major, timeZone);
    return starts.map((start, i) => ({ start, end: starts[i + 1] ?? hi })).filter(band => band.end > lo);
  }, [lo, hi, major, timeZone]);
  const axis = useMemo(() => ({ ticks, bands, step, major }), [ticks, bands, step, major]);

  const measureCache = useRef(new Map<string, number>());
  const measure = useCallback((text: string) => {
    let w = measureCache.current.get(text);
    if (w === undefined) {
      w = textWidth(text, CLASSIC.LABEL_FONT);
      measureCache.current.set(text, w);
    }
    return w;
  }, []);

  // Events of the styled views (all not hidden; the visible ones get their x below)
  const styledAll = useMemo<StyledEvent[]>(
    () =>
      !styled
        ? []
        : model.events
            .filter(e => !hidden.has(e.category))
            .map(e => {
              const look = lookOf(e.category);
              const rawIcon = iconField ? String(e.row[iconField] ?? '').trim() : '';
              return {
                id: e.id,
                time: e.time,
                x: 0,
                label: e.label,
                category: e.category,
                row: e.row,
                level: look.level,
                color: look.color,
                lane: laneField ? String(e.row[laneField] ?? '') : e.category,
                value: sizeField ? toNumber(e.row[sizeField]) : null,
                icon: (rawIcon && (iconMap[rawIcon] || rawIcon)) || String(p.defaultIcon || '') || 'card'
              };
            }),
    [styled, model.events, hidden, lookOf, iconField, laneField, sizeField, iconMap, p.defaultIcon]
  );

  const visible = useMemo(
    () =>
      (styled ? styledAll : model.events.filter(e => !hidden.has(e.category)))
        .filter(e => e.time >= lo && e.time <= hi)
        .map(e => ({ ...(e as StyledEvent), x: toX(e.time) })),
    [styled, styledAll, model.events, lo, hi, hidden, toX]
  );

  const markers = useTimelineMarkers({ markersDef, theme, t, params, rows, lo, hi });

  const { classic, laneModel, lanes, topIds, minimapOn, track, cards, height, clustered } = useTimelineStyleLayout({
    t,
    style,
    styled,
    fullscreen,
    maxRows,
    boxHeight: box.height,
    plotW,
    plotLeft,
    visible,
    styledAll,
    measure,
    laneField,
    colorField,
    lookOf,
    markers,
    p
  });
  const rowById = useMemo(() => new Map(model.events.map(e => [e.id, e])), [model.events]);

  // ------------------------------------------------------------------ interaction
  const [hover, setHover] = useState<{ target: HoverTarget; x: number; y: number } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const { onPointerDown, onPointerMove, onPointerEnd, dragging } = useTimelinePanZoom({
    domainRef,
    timeAt,
    zoomable,
    plotW,
    boxNode: box.node,
    inset,
    setUserDomain,
    setHover,
    setSelected
  });

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  const zoomBy = (factor: number) => setUserDomain(zoomDomain(lo, hi, factor, (lo + hi) / 2));

  const activate = (pin: HoverTarget) => {
    if (pin.cluster) {
      const first = pin.events[0].time,
        last = pin.events[pin.events.length - 1].time;
      const pad = Math.max((last - first) * 0.25, 5 * MINUTE);
      setUserDomain([first - pad, last + pad]);
      setHover(null);
      return;
    }
    setSelected(pin.id);
    if (editMode) return;
    const row = rowById.get(pin.id)?.row;
    if (!row) return;
    if (clickAction === 'select') announceSelection(row, component.id);
    else if (clickAction === 'param' && p.selectionParam) setPageParam(String(p.selectionParam), row[String(p.selectionField || p.idField || '')]);
    else if (clickAction === 'link') {
      const href = internalPageLink(link, row);
      if (href && !followInWindow(link, href, undefined)) navigate(href);
    }
  };
  const onHover = useCallback((target: HoverTarget | null, x?: number, y?: number) => {
    setHover(target ? { target, x: x ?? 0, y: y ?? 0 } : null);
  }, []);

  // ------------------------------------------------------------------ render
  const title = resolveI18n(component.content, t);
  const lowContrast = new Set(theme.lowContrast.map(c => c.toLowerCase()));
  const inkFor = (color: string) => (lowContrast.has(color.toLowerCase()) || !color.startsWith('#') ? theme.ink.primary : color);
  const categoryLabel = (category: string) => (styled ? lookOf(category).label : colors.get(category)?.label) || category;
  const swatch = (category: string) => <CategorySwatch styled={styled} look={lookOf(category)} color={colorOf(category)} theme={theme} />;

  const tooltip = hover && (
    <EventTimelineTooltip
      pin={hover.target}
      theme={theme}
      t={t}
      timeZone={timeZone}
      locale={locale}
      styled={styled}
      rowById={rowById}
      subtitleField={subtitleField}
      countryField={countryField}
      tooltipFields={tooltipFields}
      labelOptions={labelOptions}
      swatch={swatch}
      categoryLabel={categoryLabel}
    />
  );

  const font = styled ? TL_FONT : MARKS.fontFamily;

  const viewProps: ViewProps = {
    theme,
    width: box.width,
    plotLeft,
    plotW,
    lo,
    hi,
    toX,
    axis,
    markers,
    timeZone,
    locale,
    selected,
    hoverId: hover?.target.id ?? null,
    onHover,
    onActivate: activate,
    t: t
  };
  void iconVersion; // uploaded icons arriving re-render the views
  const minimap =
    minimapOn && (track || cards) ? (
      <Minimap
        theme={theme}
        x={plotLeft}
        y={(track || cards)!.minimapTop}
        width={plotW}
        height={CARD.minimapH}
        full={minimapExtent(
          styledAll.map(e => e.time),
          [lo, hi]
        )}
        view={[lo, hi]}
        events={styledAll.map(e => ({ time: e.time, critical: e.level === 'critical' }))}
        timeZone={timeZone}
        locale={locale}
        label={t('widget.eventtimeline.minimap', { defaultValue: 'Overview: drag the window to choose the range' })}
        onChange={view => {
          setUserDomain(view);
          setHover(null);
        }}
      />
    ) : null;

  const drawing =
    plotW <= 0 ? null : style === 'classic' ? (
      <ClassicView {...viewProps} pins={classic?.pins ?? ([] as Pin[])} height={height} visibleCount={visible.length} colorOf={colorOf} inkFor={inkFor} />
    ) : style === 'lanes' && lanes && laneModel ? (
      <LanesView
        {...viewProps}
        geometry={lanes}
        lanes={laneModel.lanes}
        events={visible as StyledEvent[]}
        topIds={topIds}
        laneColor={lane => (laneField === colorField ? lookOf(lane.key).color : statusTone(lane.level, theme, neutralInk(theme)))}
      />
    ) : style === 'track' && track ? (
      <TrackView {...viewProps} geometry={track} minimap={minimap} />
    ) : style === 'card' && cards ? (
      <CardView
        {...viewProps}
        geometry={cards}
        minimap={minimap}
        categoryLabel={categoryLabel}
        subtitleOf={e => (subtitleField ? String(e.row[subtitleField] ?? '') : '')}
        countryOf={e => (countryField ? String(e.row[countryField] ?? '') : '')}
      />
    ) : null;

  const body = (
    <div
      className="apb-event-timeline"
      data-fullscreen={fullscreen ? 'true' : undefined}
      data-timeline-style={style}
      style={{
        width: '100%',
        height: fullscreen ? '100%' : undefined,
        display: 'flex',
        flexDirection: 'column',
        padding: styled ? '12px 14px 10px' : 10,
        boxSizing: 'border-box',
        background: theme.surface,
        border: `1px solid ${theme.grid}`,
        borderRadius: 'var(--apb-radius)',
        color: theme.ink.primary,
        fontFamily: font
      }}
    >
      <EventTimelineToolbar
        t={t}
        theme={theme}
        styled={styled}
        title={title}
        titleIcon={p.titleIcon}
        titleIconColor={p.titleIconColor}
        showRange={showRange}
        lo={lo}
        hi={hi}
        axis={axis}
        rangeAnchor={rangeAnchor}
        rangeDate={rangeDate}
        timeZone={timeZone}
        writeRange={writeRange}
        zoomable={zoomable}
        zoomBy={zoomBy}
        setUserDomain={setUserDomain}
        setHidden={setHidden}
        setSelected={setSelected}
        fullscreen={fullscreen}
        setFullscreen={setFullscreen}
      />
      <EventTimelineLegend
        t={t}
        theme={theme}
        styled={styled}
        chips={toneChipsMode(p.toneChips)}
        categories={categories}
        colors={colors}
        lookOf={lookOf}
        events={model.events}
        hidden={hidden}
        setHidden={setHidden}
        markers={markers}
        locale={locale}
        timeZone={timeZone}
      />
      {error ? (
        <div role="alert" style={{ padding: 10, fontSize: 12, color: theme.status.critical }}>
          {error}
        </div>
      ) : (
        <div
          ref={box.ref}
          style={{
            position: 'relative',
            width: '100%',
            flex: fullscreen ? 1 : undefined,
            minHeight: height,
            opacity: loading ? 0.55 : 1,
            touchAction: zoomable ? 'pan-y' : undefined,
            cursor: zoomable ? (dragging ? 'grabbing' : 'grab') : undefined,
            userSelect: 'none',
            overflow: fullscreen ? 'auto' : undefined
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onPointerLeave={() => setHover(null)}
          onKeyDown={event => {
            if (event.key === 'Escape' && selected) setSelected(null);
          }}
        >
          {drawing}
          {!loading && model.events.length === 0 && (
            <div
              style={{
                position: 'absolute',
                inset: `${CLASSIC.FIRST_ROW_Y}px 0 0 0`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 12,
                color: theme.ink.muted
              }}
            >
              {resolveI18n(p.emptyText, t) || t('widget.eventtimeline.noEvents', { defaultValue: 'No events' })}
            </div>
          )}
          {hover && tooltip && box.node && (
            <EventTimelineTooltipBox node={box.node} x={hover.x} y={hover.y} styled={styled} theme={theme}>
              {tooltip}
            </EventTimelineTooltipBox>
          )}
        </div>
      )}
      <EventTimelineNotes t={t} theme={theme} sample={sample} clustered={clustered} skipped={model.skipped} truncated={truncated} />
    </div>
  );

  if (!fullscreen) return body;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title || t('widget.eventtimeline.title', { defaultValue: 'Timeline' })}
      style={{ position: 'fixed', inset: 0, zIndex: 1400, background: 'rgba(15,18,24,0.4)', padding: 24, boxSizing: 'border-box', display: 'flex' }}
      onMouseDown={event => {
        if (event.target === event.currentTarget) setFullscreen(false);
      }}
    >
      {body}
    </div>,
    document.body
  );
};

export default EventTimelineComponent;
