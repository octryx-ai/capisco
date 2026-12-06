import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ComponentRenderProps } from '../registry';
import { useVizTheme, MARKS, tabularNums } from '../../viz';
import type { TableColumn } from '../../viz';
import { resolveI18n } from '../../utils/textResolve';
import { fieldLabel } from '../../utils/fieldLabels';
import {
  HoverTip,
  VizCard,
  aggOf,
  emitPoint,
  fieldOr,
  formatOf,
  intProp,
  labelOf,
  sequentialScale,
  useBoxSize,
  useCrossHighlight,
  useWidgetRows,
  valueText,
  vizOptions
} from '../vizkit';
import { countryName } from '../countrycontext/countryModel';
import type { CountryShape } from '../countrycontext/countryModel';
import { EUROPE_BOX, WORLD_BOX, aliasIndex, buildChoropleth, fitBox } from './choroplethModel';
import { inferCountry, loadRegions, regionView } from './regions';
import type { RegionFile } from './regions';
import { showSummary } from '../widgetSummary';

/**
 * World map by value (choropleth): every country with a value is filled from
 * the single-hue scale, countries without one stay neutral land. Outlines are
 * the bundled Natural Earth 1:50m countries (public domain,
 * assets/COUNTRIES.md) - no map tiles, no external request.
 */
const SAMPLE = [
  ['JP', 420],
  ['MX', 380],
  ['FR', 210],
  ['GB', 330],
  ['NL', 140],
  ['IT', 120],
  ['ES', 95],
  ['US', 260],
  ['BR', 70],
  ['NG', 160],
  ['IN', 90],
  ['CN', 60],
  ['RU', 110],
  ['TR', 85],
  ['AE', 75],
  ['PL', 50],
  ['SE', 30],
  ['CA', 40],
  ['AU', 35],
  ['ZA', 45]
].map(([country, orders]) => ({ country, orders }));

/** regions mode sample: US states by ISO 3166-2 code (invented values) */
const REGION_SAMPLE = [
  ['US-CA', 310],
  ['US-TX', 180],
  ['US-NY', 260],
  ['US-FL', 160],
  ['US-IL', 140],
  ['US-PA', 220],
  ['US-OH', 120],
  ['US-GA', 90],
  ['US-NC', 70],
  ['US-MI', 60],
  ['US-WA', 40],
  ['US-AZ', 35],
  ['US-MA', 50],
  ['US-CO', 25],
  ['US-OR', 22],
  ['US-NV', 30]
].map(([region, orders]) => ({ region, orders }));

let shapesCache: Promise<CountryShape[]> | null = null;
const loadShapes = () => {
  if (!shapesCache) shapesCache = import('../../assets/countries.json').then(m => (m.default || m) as unknown as CountryShape[]);
  return shapesCache;
};

const LEGEND_H = 32;

export const ChoroplethComponent: React.FC<ComponentRenderProps> = ({ component, editMode, pageId }) => {
  const { t, i18n } = useTranslation();
  const theme = useVizTheme(component.properties?.palette);
  const props = component.properties || {};
  const opts = vizOptions(props);
  // mapLevel 'regions': first-level regions of one country (Natural Earth admin-1, assets/admin1, lazy per country)
  const regionsMode = props.mapLevel === 'regions';
  const data = useWidgetRows(component, editMode, regionsMode ? REGION_SAMPLE : SAMPLE);
  // the code column: country codes, or in regions mode the region codes / names
  const countryField = regionsMode
    ? fieldOr(props.regionField, data.columns, 'x', 0, data.sample ? 'region' : '')
    : fieldOr(props.countryField, data.columns, 'x', 0, data.sample ? 'country' : '');
  const valueField = fieldOr(props.valueField, data.columns, 'metric', 0, data.sample ? 'orders' : '');
  const agg = aggOf(props.agg, 'sum');
  const format = formatOf(data.columns, valueField, props.valueFormat);
  const steps = intProp(props.colorSteps, 5, 3, 9);
  const region = String(props.region || 'world');
  const lang = i18n?.resolvedLanguage || i18n?.language || 'en';

  const [shapes, setShapes] = useState<CountryShape[] | null>(null);
  const [shapeError, setShapeError] = useState<string | null>(null);
  useEffect(() => {
    if (regionsMode) return;
    let live = true;
    loadShapes()
      .then(s => {
        if (live) setShapes(s);
      })
      .catch(() => {
        if (live) setShapeError(t('workbench.mapLoadFailed', { defaultValue: 'The country reference could not be loaded.' }));
      });
    return () => {
      live = false;
    };
  }, [t, regionsMode]);

  const regionCountry = regionsMode
    ? String(props.regionCountry || '')
        .trim()
        .toUpperCase() || inferCountry(data.rows.map(r => r?.[countryField]))
    : null;
  const [regionFile, setRegionFile] = useState<RegionFile | null>(null);
  const [regionFailed, setRegionFailed] = useState<string | null>(null);
  useEffect(() => {
    setRegionFile(null);
    setRegionFailed(null);
    if (!regionCountry) return;
    let live = true;
    loadRegions(regionCountry)
      .then(f => {
        if (live) setRegionFile(f);
      })
      .catch(() => {
        if (live) setRegionFailed(regionCountry);
      });
    return () => {
      live = false;
    };
  }, [regionCountry]);
  const regionError = regionFailed
    ? t('widget.choropleth.noRegions', { defaultValue: 'There are no region outlines for {{country}}.', country: regionFailed })
    : null;
  const drawn = regionsMode ? regionFile?.regions || null : shapes;
  const view = regionsMode && regionFile ? regionView(regionFile) : null;
  const nameOf = (s: CountryShape) => (regionsMode ? s.name : countryName(s, lang));

  const index = useMemo(() => aliasIndex(drawn || []), [drawn]);
  const model = useMemo(() => buildChoropleth(data.rows, countryField, valueField, agg, index), [data.rows, countryField, valueField, agg, index]);
  const scale = useMemo(() => sequentialScale(theme, model.values, steps), [theme, model.values, steps]);
  const viewBox = view
    ? view.viewBox
    : region === 'europe'
      ? EUROPE_BOX
      : region === 'data'
        ? fitBox([...model.byShape.values()].map(c => c.shape))
        : WORLD_BOX;
  const { ref, size } = useBoxSize();
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  // cross-filter set by this map: the chosen countries / regions full, the other values muted
  const highlight = useCrossHighlight(component.id, props);

  const valueLabel = labelOf(data.columns, valueField) || fieldLabel(valueField, t) || t('widget.hierarchy.rows', { defaultValue: 'Rows' });
  const ranked = useMemo(() => [...model.byShape.values()].sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity)), [model.byShape]);
  const rankOf = (id: string) => ranked.findIndex(c => c.shape.id === id) + 1;
  const iso2 = (s: CountryShape) => (regionsMode ? s.id : s.aliases.find(a => /^[A-Z]{2}$/.test(a)) || s.id);

  const onClick = (id: string) => {
    const c = model.byShape.get(id);
    if (!c) return;
    emitPoint(opts, {
      componentId: component.id,
      pageId,
      queryName: props.queryName,
      chartType: regionsMode ? 'regionmap' : 'choropleth',
      x: c.raw,
      value: c.value,
      series: { key: valueField, label: valueLabel },
      row: { [countryField]: c.raw, [valueField || 'value']: c.value }
    });
  };

  const tableColumns: TableColumn[] = [
    { key: 'code', label: fieldLabel(countryField, t) || t('widget.choropleth.country', { defaultValue: 'Country' }), align: 'left' },
    { key: 'name', label: t('widget.choropleth.name', { defaultValue: 'Name' }), align: 'left' },
    { key: 'value', label: valueLabel }
  ];
  const exportRows = useMemo(() => ranked.map(c => ({ code: iso2(c.shape), name: nameOf(c.shape), value: c.value })), [ranked, lang, regionsMode]);
  const tableRows = useMemo(() => exportRows.map(r => ({ ...r, value: valueText(r.value, format) })), [exportRows, format]);

  const notes: string[] = [];
  if (model.unknown.size > 0) {
    const codes = [...model.unknown.keys()];
    const list = codes.slice(0, 8).join(', ') + (codes.length > 8 ? ' …' : '');
    notes.push(
      regionsMode
        ? t('widget.choropleth.unknownRegion', {
            defaultValue: 'No region of {{country}} matches these values, they are not drawn: {{codes}}.',
            country: regionCountry,
            codes: list
          })
        : t('widget.choropleth.unknown', { defaultValue: '{{n}} codes have no country outline and are not drawn: {{codes}}.', n: codes.length, codes: list })
    );
  }
  if (data.truncated) notes.push(t('widget.calendar.truncated', { defaultValue: 'The query was cut at its row limit - later days may be missing.' }));

  const mapH = Math.max(0, size.h - LEGEND_H);
  const hovered = hover ? model.byShape.get(hover.id) : undefined;
  const hoveredShape = hover ? hovered?.shape || (drawn || []).find(s => s.id === hover.id) : undefined;
  const clickable = !!opts.pointClick;

  return (
    <VizCard
      theme={theme}
      title={resolveI18n(component.content, t) || t('widget.choropleth.title', { defaultValue: 'World map' })}
      showSummary={showSummary(component.properties)}
      summary={[
        valueLabel,
        regionsMode
          ? t('widget.choropleth.regions', { defaultValue: '{{n}} regions of {{country}}', n: model.byShape.size, country: regionCountry || '?' })
          : t('widget.choropleth.countries', { defaultValue: '{{n}} countries', n: model.byShape.size })
      ]
        .filter(Boolean)
        .join(' · ')}
      loading={data.loading || (regionsMode ? !!regionCountry && !regionFile && !regionError : !shapes && !shapeError)}
      error={data.error || (regionsMode ? regionError : shapeError)}
      empty={(model.byShape.size === 0 && !data.loading && !!drawn) || (regionsMode && !regionCountry && !data.loading)}
      emptyText={
        !countryField
          ? regionsMode
            ? t('widget.choropleth.noRegionField', { defaultValue: 'No region column (regionField) configured' })
            : t('widget.choropleth.noCountryField', { defaultValue: 'No country column (countryField) configured' })
          : regionsMode && !regionCountry
            ? t('widget.choropleth.noRegionCountry', { defaultValue: 'Which country? Set regionCountry, or use ISO 3166-2 codes such as US-CA.' })
            : resolveI18n(props.emptyText, t) || undefined
      }
      tableColumns={tableColumns}
      tableRows={tableRows}
      exportRows={exportRows}
      notes={notes}
      exportMenu={opts.exportMenu}
    >
      <div ref={ref} style={{ position: 'relative', width: '100%', height: '100%' }} onMouseLeave={() => setHover(null)}>
        {drawn && size.w > 0 && mapH > 0 && (
          <svg
            data-export="chart"
            width={size.w}
            height={size.h}
            role="img"
            style={{ display: 'block', fontFamily: MARKS.fontFamily }}
            aria-label={
              regionsMode
                ? t('widget.choropleth.regionsAria', {
                    defaultValue: 'Map of the regions of {{country}} by {{label}}',
                    country: regionCountry,
                    label: valueLabel
                  })
                : t('widget.choropleth.aria', { defaultValue: 'World map of {{label}}', label: valueLabel })
            }
          >
            <svg x={0} y={0} width={size.w} height={mapH} viewBox={viewBox} preserveAspectRatio="xMidYMid meet">
              <g transform={view && view.k !== 1 ? `scale(${view.k.toFixed(4)} 1)` : undefined}>
                {drawn.map(s => {
                  const c = model.byShape.get(s.id);
                  const fill = c && c.value !== null ? scale.color(c.value) : theme.grid;
                  const active = hover?.id === s.id;
                  return (
                    <path
                      key={s.id}
                      d={s.path}
                      fill={fill}
                      stroke={active ? theme.ink.primary : theme.surface}
                      strokeWidth={active ? 1.5 : 0.6}
                      vectorEffect="non-scaling-stroke"
                      style={{ cursor: clickable && c ? 'pointer' : 'default' }}
                      opacity={c && highlight.active ? highlight.opacity(c.raw) : undefined}
                      onMouseMove={e => {
                        const box = (e.currentTarget.ownerSVGElement?.ownerSVGElement || e.currentTarget.ownerSVGElement)!.getBoundingClientRect();
                        setHover({ id: s.id, x: e.clientX - box.left, y: e.clientY - box.top });
                      }}
                      role={c && clickable ? 'button' : undefined}
                      tabIndex={c && clickable ? 0 : undefined}
                      onKeyDown={
                        c && clickable
                          ? e => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onClick(s.id);
                              }
                            }
                          : undefined
                      }
                      aria-label={c ? `${nameOf(s)}: ${valueText(c.value, format)}` : undefined}
                      onClick={() => onClick(s.id)}
                    />
                  );
                })}
              </g>
            </svg>
            <g transform={`translate(4,${mapH + 6})`}>
              {scale.swatches.map((sw, i) => (
                <rect key={sw + i} x={i * 30} y={0} width={28} height={8} rx={2} fill={sw}>
                  <title>{`${valueText(scale.edges[i], format)} – ${valueText(scale.edges[i + 1], format)}`}</title>
                </rect>
              ))}
              <text x={0} y={19} fontSize={10} fill={theme.ink.muted} style={tabularNums}>
                {valueText(scale.min, format)}
              </text>
              <text x={scale.swatches.length * 30 - 2} y={19} textAnchor="end" fontSize={10} fill={theme.ink.muted} style={tabularNums}>
                {valueText(scale.max, format)}
              </text>
              <rect x={scale.swatches.length * 30 + 16} y={0} width={14} height={8} rx={2} fill={theme.grid} />
              <text x={scale.swatches.length * 30 + 34} y={8} fontSize={10} fill={theme.ink.muted}>
                {t('widget.choropleth.noValue', { defaultValue: 'no value' })}
              </text>
              <text x={size.w - 8} y={19} textAnchor="end" fontSize={9} fill={theme.ink.muted}>
                Natural Earth
              </text>
            </g>
          </svg>
        )}
        {hover && hoveredShape && (
          <HoverTip theme={theme} x={hover.x} y={hover.y} box={size}>
            <div style={{ color: theme.ink.secondary, marginBottom: 2 }}>
              {nameOf(hoveredShape)} ({iso2(hoveredShape)})
            </div>
            {hovered ? (
              <>
                <div style={tabularNums}>
                  <strong>{valueText(hovered.value, format)}</strong> {valueLabel}
                </div>
                <div style={{ color: theme.ink.muted }}>
                  {t('widget.choropleth.rank', { defaultValue: 'Rank {{rank}} of {{n}}', rank: rankOf(hovered.shape.id), n: ranked.length })}
                </div>
              </>
            ) : (
              <div style={{ color: theme.ink.muted }}>{t('widget.choropleth.noValue', { defaultValue: 'no value' })}</div>
            )}
          </HoverTip>
        )}
      </div>
    </VizCard>
  );
};

export default ChoroplethComponent;
