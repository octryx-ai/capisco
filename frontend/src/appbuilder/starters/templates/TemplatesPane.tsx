import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, X } from 'lucide-react';
import { useAppBuilderStore } from '../../store';
import type { ContainerComponent } from '../../types';
import type { DatasetFields } from '../../chartquery/types';
import { currentPageId, fetchDatasetFields } from '../../chartquery/api';
import { aggregateLabels } from '../../components/chartbuilder/texts';
import { TilePreview } from '../../components/widgeteditor/panes/TilePreview';
import type { AddTileDetail } from '../../components/tiles/tileEvents';
import type { PageFiltersDef } from '../../pagefilters/model';
import { DEFAULT_RANGES, parsePageFilters } from '../../pagefilters/model';
import { rangeText } from '../../pagefilters/labels';
import { resolveI18n } from '../../utils/textResolve';
import type { Answers } from './answers';
import { categoryFields, compareForRange, defaultAnswers, grainForRange, measureOptions, timeFields } from './answers';
import type { BuiltTile } from './build';
import { buildTemplate, plannedHeader } from './build';
import type { SlotId, TemplateDef } from './registry';
import { COMPARE_OPTIONS, GRAIN_OPTIONS, SLOTS, TEMPLATES, slotsOf } from './registry';
import { TemplateSketch } from './TemplateSketch';
import { previewKey, usePreviews } from './usePreviews';
import { appendSections, insertTiles, sectionOf, takenNames } from '../insert';
import '../../components/widgeteditor/widgetEditor.css';
import { dateLocale } from '../../../utils/intlLocale';

interface Props {
  /** a new page: several templates at once, laid out as one section, with the page header */
  page: boolean;
  target?: AddTileDetail;
  datasets: Array<{ id: string | number; name: string }>;
  onDone: () => void;
  onCancel: () => void;
}

/** The dataset the page reads most, else the only one. */
const startDataset = (datasets: Props['datasets']): string => {
  const used = Object.values(useAppBuilderStore.getState().pageQueries || {})
    .map(q => String(q.datasetId ?? ''))
    .filter(Boolean);
  const counts = used.reduce<Record<string, number>>((acc, id) => ({ ...acc, [id]: (acc[id] || 0) + 1 }), {});
  const known = (id: string) => datasets.some(d => String(d.id) === id);
  return (
    Object.keys(counts)
      .filter(known)
      .sort((a, b) => counts[b] - counts[a])[0] || (datasets.length ? String(datasets[0].id) : '')
  );
};

const MAX_MEASURES = 4;
const MAX_FILTERS = 3;

/**
 * "Templates": pick building blocks, answer their few questions, see the tiles live, add them. Each tile is a chart
 * query of its own, exactly as the tile editor writes one - opened later, it edits like any other tile.
 */
export const TemplatesPane: React.FC<Props> = ({ page, target, datasets, onDone, onCancel }) => {
  const { t, i18n } = useTranslation();
  const tr = (x: { key: string; text: string }) => t(x.key, { defaultValue: x.text });
  const rawHeader = useAppBuilderStore(s => (s.settings as Record<string, unknown> | null)?.pageFilters);
  const existingHeader = useMemo(() => parsePageFilters({ pageFilters: rawHeader }), [rawHeader]);
  const crossFilterOn = useAppBuilderStore(s => s.settings?.crossFilter === 'on');
  const [selected, setSelected] = useState<string[]>(() => (page ? TEMPLATES.filter(x => x.pageDefault).map(x => x.id) : ['kpiRow']));
  const [datasetId, setDatasetId] = useState(() => startDataset(datasets));
  const [fields, setFields] = useState<DatasetFields | null>(null);
  const [fieldsState, setFieldsState] = useState<{ loading: boolean; error: string | null }>({ loading: false, error: null });
  const [answers, setAnswers] = useState<Answers | null>(null);
  // the header: a new page gets one; on a page without one it is offered
  const [withHeader, setWithHeader] = useState(page && !existingHeader);
  const [rangeToken, setRangeToken] = useState('7d');
  const [filterFields, setFilterFields] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!datasetId) {
      setFields(null);
      return;
    }
    const abort = new AbortController();
    setFieldsState({ loading: true, error: null });
    fetchDatasetFields(datasetId, currentPageId(), abort.signal)
      .then(f => {
        setFields(f);
        setFieldsState({ loading: false, error: null });
      })
      .catch(e => {
        if (!abort.signal.aborted) {
          setFields(null);
          setFieldsState({ loading: false, error: e instanceof Error ? e.message : String(e) });
        }
      });
    return () => abort.abort();
  }, [datasetId]);

  // answers that fit the dataset (kept where they still fit); the grain and comparison follow the range
  useEffect(() => {
    if (!fields) return;
    setAnswers(prev => {
      const next = defaultAnswers(fields, prev ? { ...prev, datasetId } : undefined);
      return prev ? next : { ...next, grain: grainForRange(rangeToken), compare: compareForRange(rangeToken) };
    });
  }, [fields]);

  const templates = useMemo(() => TEMPLATES.filter(x => selected.includes(x.id)), [selected]);
  const slots = slotsOf(templates);
  const categories = categoryFields(fields);
  const chosenFilters = filterFields ?? (answers?.category && slots.includes('category') ? [answers.category] : []);

  // the header the tiles follow: the page's own, else the planned one (a new page, or offered), else none
  const plan = useMemo(() => {
    if (existingHeader || !withHeader || !fields || !answers) return null;
    return plannedHeader({ rangeToken, filterFields: chosenFilters }, fields, answers.datasetId, takenNames());
  }, [existingHeader, withHeader, fields, answers?.datasetId, rangeToken, chosenFilters.join(',')]);
  const header: PageFiltersDef | null = existingHeader || plan?.header || null;

  const tiles: BuiltTile[] = useMemo(() => {
    if (!fields || !answers || !fields.chartable) return [];
    const taken = [...takenNames(), ...(plan?.queries.map(q => q.name) || [])];
    return templates.flatMap(tpl => buildTemplate(tpl, answers, { fields, header, taken, t, crossFilterOn }));
  }, [templates, answers, fields, header, crossFilterOn]);
  const previews = usePreviews(tiles, plan?.header || null);
  const missing = slots.filter(s => (s === 'time' && !answers?.time) || (s === 'category' && !answers?.category));

  const toggle = (tpl: TemplateDef) => setSelected(list => (list.includes(tpl.id) ? list.filter(x => x !== tpl.id) : page ? [...list, tpl.id] : [tpl.id]));
  const set = (patch: Partial<Answers>) => setAnswers(a => (a ? { ...a, ...patch } : a));
  const aggs = aggregateLabels(t);
  const measureOpts = measureOptions(fields, a => aggs[a], t('starters.rows', { defaultValue: 'Number of rows' }));

  const apply = () => {
    setError(null);
    try {
      const components = tiles.map(x => x.component);
      const queries = [...(plan?.queries || []), ...tiles.map(x => x.query)];
      if (page) appendSections([sectionOf(components)], queries, plan?.header || null);
      else insertTiles(components, queries, target || {}, plan?.header || null);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const measureSelect = (value: string, onChange: (v: string) => void, label: string) => (
    <select className="apb-we-select" value={value} onChange={e => onChange(e.target.value)} aria-label={label}>
      {(['metric', 'count', 'field'] as const).map(group => {
        const opts = measureOpts.filter(o => o.group === group);
        if (!opts.length) return null;
        const groupLabel =
          group === 'metric'
            ? t('starters.measureGroup.metric', { defaultValue: 'Key figures of the dataset' })
            : group === 'count'
              ? t('starters.measureGroup.count', { defaultValue: 'Rows' })
              : t('starters.measureGroup.field', { defaultValue: 'Fields' });
        return (
          <optgroup key={group} label={groupLabel}>
            {opts.map(o => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </optgroup>
        );
      })}
    </select>
  );

  const question = (slot: SlotId) => {
    if (!answers) return null;
    const label = tr(SLOTS[slot].label);
    const id = `apb-start-q-${slot}`;
    let control: React.ReactNode = null;
    switch (slot) {
      case 'measures':
        control = (
          <div className="apb-start-measures">
            {answers.measures.map((m, i) => (
              <div key={i} className="apb-start-measure">
                {measureSelect(m, v => set({ measures: answers.measures.map((x, k) => (k === i ? v : x)) }), `${label} ${i + 1}`)}
                {answers.measures.length > 1 && (
                  <button
                    type="button"
                    className="apb-cb-iconbtn"
                    onClick={() => set({ measures: answers.measures.filter((_, k) => k !== i) })}
                    aria-label={t('starters.measureRemove', { defaultValue: 'Remove key figure {{n}}', n: i + 1 })}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
            {answers.measures.length < MAX_MEASURES && measureOpts.length > 0 && (
              <button
                type="button"
                className="apb-cb-btn apb-cb-btn--small apb-cb-btn--ghost"
                onClick={() =>
                  set({ measures: [...answers.measures, measureOpts.find(o => !answers.measures.includes(o.value))?.value || measureOpts[0].value] })
                }
              >
                <Plus size={13} aria-hidden="true" /> {t('starters.measureAdd', { defaultValue: 'Key figure' })}
              </button>
            )}
          </div>
        );
        break;
      case 'measure':
        control = measureSelect(answers.measures[0] || '', v => set({ measures: [v, ...answers.measures.slice(1)] }), label);
        break;
      case 'time':
        control = (
          <select id={id} className="apb-we-select" value={answers.time || ''} onChange={e => set({ time: e.target.value || undefined })}>
            {!answers.time && <option value="">{t('starters.none', { defaultValue: '— none —' })}</option>}
            {timeFields(fields).map(f => (
              <option key={f.name} value={f.name}>
                {f.label || f.name}
              </option>
            ))}
          </select>
        );
        break;
      case 'category':
        control = (
          <select id={id} className="apb-we-select" value={answers.category || ''} onChange={e => set({ category: e.target.value || undefined })}>
            {!answers.category && <option value="">{t('starters.none', { defaultValue: '— none —' })}</option>}
            {categories.map(f => (
              <option key={f.name} value={f.name}>
                {f.label || f.name}
              </option>
            ))}
          </select>
        );
        break;
      case 'grain':
        control = (
          <select id={id} className="apb-we-select" value={answers.grain} onChange={e => set({ grain: e.target.value as Answers['grain'] })}>
            {GRAIN_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>
                {tr(o.label)}
              </option>
            ))}
          </select>
        );
        break;
      case 'compare':
        control = (
          <select id={id} className="apb-we-select" value={answers.compare} onChange={e => set({ compare: e.target.value })}>
            {COMPARE_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>
                {tr(o.label)}
              </option>
            ))}
          </select>
        );
        break;
    }
    const hint = SLOTS[slot].hint;
    return (
      <div key={slot} className={`apb-start-q${slot === 'measures' ? ' apb-start-q--wide' : ''}`}>
        {slot === 'measures' ? (
          <span className="apb-start-q__label">{label}</span>
        ) : (
          <label className="apb-start-q__label" htmlFor={id}>
            {label}
          </label>
        )}
        {control}
        {hint && <span className="apb-cb-muted">{tr(hint)}</span>}
      </div>
    );
  };

  const blocked = !fields || !answers || !fields.chartable || !tiles.length || missing.length > 0 || tiles.some(x => x.built.problems.length);
  const lang = dateLocale(i18n?.language);

  return (
    <div className="apb-start-body">
      <div className="apb-start-tpl">
        <div className="apb-start-tpl__list" role="group" aria-label={t('starters.templates.choose', { defaultValue: 'Building blocks' })}>
          <p className="apb-cb-muted">
            {page
              ? t('starters.templates.pickPage', { defaultValue: 'Choose the blocks of the new page.' })
              : t('starters.templates.pickTile', { defaultValue: 'Choose a block - it is added where you clicked.' })}
          </p>
          {TEMPLATES.map(tpl => (
            <button
              key={tpl.id}
              type="button"
              className="apb-start-card"
              aria-pressed={selected.includes(tpl.id)}
              data-template={tpl.id}
              onClick={() => toggle(tpl)}
            >
              <TemplateSketch sketch={tpl.sketch} />
              <span className="apb-start-card__text">
                <span className="apb-start-card__name">{tr(tpl.name)}</span>
                <span className="apb-start-card__desc">{tr(tpl.description)}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="apb-start-tpl__main">
          <section className="apb-start-questions" aria-label={t('starters.templates.questions', { defaultValue: 'Questions' })}>
            <div className="apb-start-q">
              <label className="apb-start-q__label" htmlFor="apb-start-dataset">
                {t('starters.dataset', { defaultValue: 'Which data?' })}
              </label>
              <select
                id="apb-start-dataset"
                className="apb-we-select"
                value={datasetId}
                onChange={e => {
                  setDatasetId(e.target.value);
                  setFilterFields(null);
                }}
              >
                {!datasetId && <option value="">{t('starters.choose', { defaultValue: 'Choose …' })}</option>}
                {datasets.map(d => (
                  <option key={d.id} value={String(d.id)}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            {fieldsState.loading && (
              <p className="apb-cb-muted" aria-live="polite">
                {t('starters.fieldsLoading', { defaultValue: 'Reading the fields …' })}
              </p>
            )}
            {fieldsState.error && (
              <p className="apb-cb-error" role="alert">
                {fieldsState.error}
              </p>
            )}
            {fields && !fields.chartable && (
              <p className="apb-cb-error" role="alert">
                {fields.reason || t('starters.notChartable', { defaultValue: 'Tiles by fields cannot read this dataset.' })}
              </p>
            )}
            {fields?.chartable && answers && slots.map(question)}
          </section>

          {fields?.chartable && answers && (
            <section className="apb-start-header" aria-label={t('starters.header.title', { defaultValue: 'Time range & filters' })}>
              {existingHeader ? (
                <p className="apb-cb-muted">{t('starters.header.follows', { defaultValue: 'The tiles follow the page header (time range & filters).' })}</p>
              ) : (
                <>
                  <label className="apb-start-check">
                    <input type="checkbox" checked={withHeader} onChange={e => setWithHeader(e.target.checked)} />
                    <span>{t('starters.header.add', { defaultValue: 'Add the page header: time range & filters for every tile' })}</span>
                  </label>
                  {withHeader && (
                    <div className="apb-start-header__grid">
                      <div className="apb-start-q">
                        <label className="apb-start-q__label" htmlFor="apb-start-range">
                          {t('starters.header.range', { defaultValue: 'Opens with' })}
                        </label>
                        <select
                          id="apb-start-range"
                          className="apb-we-select"
                          value={rangeToken}
                          onChange={e => {
                            setRangeToken(e.target.value);
                            set({ grain: grainForRange(e.target.value), compare: compareForRange(e.target.value) });
                          }}
                        >
                          {DEFAULT_RANGES.map(r => (
                            <option key={r} value={r}>
                              {rangeText(t, r, lang)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <fieldset className="apb-start-q apb-start-filters">
                        <legend className="apb-start-q__label">{t('starters.header.filters', { defaultValue: 'Filter by' })}</legend>
                        {categories.length === 0 && (
                          <span className="apb-cb-muted">{t('starters.header.noFilters', { defaultValue: 'The dataset has no field to filter by.' })}</span>
                        )}
                        {categories.slice(0, 12).map(f => (
                          <label key={f.name} className="apb-start-check">
                            <input
                              type="checkbox"
                              checked={chosenFilters.includes(f.name)}
                              disabled={!chosenFilters.includes(f.name) && chosenFilters.length >= MAX_FILTERS}
                              onChange={e => setFilterFields(e.target.checked ? [...chosenFilters, f.name] : chosenFilters.filter(x => x !== f.name))}
                            />
                            <span>{f.label || f.name}</span>
                          </label>
                        ))}
                      </fieldset>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          <section className="apb-start-preview" aria-label={t('widgetEditor.preview', { defaultValue: 'Preview' })} aria-live="polite">
            {!tiles.length ? (
              <p className="apb-we-idle">
                {!templates.length
                  ? t('starters.templates.none', { defaultValue: 'Choose a block on the left.' })
                  : t('starters.templates.idle', { defaultValue: 'Choose the data - the tiles appear here.' })}
              </p>
            ) : (
              <div className="apb-start-grid">
                {tiles.map((tile, i) => {
                  const span = Math.min(12, Number(tile.component.columnSpan) || 12);
                  const shown: ContainerComponent =
                    tile.component.type === 'chart'
                      ? { ...tile.component, properties: { ...(tile.component.properties || {}), chartHeight: '210' } }
                      : tile.component;
                  return (
                    <figure
                      key={previewKey(tiles, i)}
                      className="apb-start-tile"
                      data-span={span}
                      style={{ gridColumn: `span ${span}` }}
                      aria-label={resolveI18n(tile.component.content, t) || undefined}
                    >
                      <TilePreview component={shown} rows={previews[previewKey(tiles, i)] || { rows: [], loading: true }} blocking={[]} />
                    </figure>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      <footer className="apb-start-foot">
        <span className="apb-cb-muted">
          {tiles.length
            ? t('starters.templates.count', { defaultValue: '{{count}} tiles, each with its own query - later each edits like any tile.', count: tiles.length })
            : ''}
        </span>
        {error && (
          <span className="apb-cb-error" role="alert">
            {error}
          </span>
        )}
        <button type="button" className="apb-cb-btn" onClick={onCancel}>
          {t('chartBuilder.cancel', { defaultValue: 'Cancel' })}
        </button>
        <button type="button" className="apb-cb-btn apb-cb-btn--primary" disabled={blocked} onClick={apply} data-start-apply="templates">
          {page ? t('starters.templates.applyPage', { defaultValue: 'Build the page' }) : t('starters.templates.apply', { defaultValue: 'Add tiles' })}
        </button>
      </footer>
    </div>
  );
};
