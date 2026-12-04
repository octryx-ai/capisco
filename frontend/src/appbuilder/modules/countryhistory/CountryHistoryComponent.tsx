import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePageQuery } from '../../hooks/usePageData';
import { loadRequiredMappingItems, subscribeMappingLists } from '../../services/mappingListCache';
import type { MappingItemDto } from '../../services/MappingListService';
import { RecordFrame } from '../RecordFrame';
import type { ComponentRenderProps } from '../registry';
import { countryName, type CountryShape } from '../countrycontext/countryModel';
import { countryHistory } from './countryHistoryModel';
import { resolveI18n } from '../../utils/textResolve';
import './countryHistory.css';

const sample = [
  { observation_id: 'sample-1', country: 'US', observed_at: '2026-10-08T07:00:00Z', role: 'origin' },
  { observation_id: 'sample-2', country: 'FR', observed_at: '2026-10-09T08:00:00Z', role: 'origin' },
  { observation_id: 'sample-3', country: 'US', observed_at: '2026-10-10T09:00:00Z', role: 'origin' }
];
export function CountryHistoryComponent({ component, editMode }: ComponentRenderProps) {
  const { t, i18n } = useTranslation();
  const p = component.properties || {};
  const query = usePageQuery(String(p.queryName || ''));
  const [assets, setAssets] = useState<{ shapes: CountryShape[]; reference?: MappingItemDto[]; error?: boolean } | null>(null);
  const [focus, setFocus] = useState('');
  const [referenceRevision, setReferenceRevision] = useState(0);
  useEffect(() => (p.referenceListId ? subscribeMappingLists(() => setReferenceRevision(v => v + 1)) : undefined), [p.referenceListId]);
  const language = i18n?.resolvedLanguage || i18n?.language || 'en';
  const preview = editMode && !p.queryName;
  const rows = preview ? sample : query.loading || query.error ? [] : query.data;
  useEffect(() => {
    let active = true;
    setAssets(null);
    Promise.all([
      import('../../assets/countries.json').then(m => m.default as CountryShape[]),
      p.referenceListId ? loadRequiredMappingItems(String(p.referenceListId)) : Promise.resolve(undefined)
    ])
      .then(([shapes, reference]) => {
        if (active) setAssets({ shapes, reference });
      })
      .catch(() => {
        if (active) setAssets({ shapes: [], error: true });
      });
    return () => {
      active = false;
    };
  }, [p.referenceListId, referenceRevision]);
  useEffect(() => setFocus(''), [rows]);
  const result = useMemo(() => {
    try {
      new Intl.DateTimeFormat(language, { timeZone: p.timeZone || 'UTC' }).format(0);
      return {
        data: countryHistory(
          rows,
          {
            countryField: p.countryField || 'country',
            timeField: p.timeField || 'observed_at',
            observationIdField: p.observationIdField || 'observation_id',
            roleField: p.roleField,
            timeZone: p.timeZone
          },
          assets?.shapes || [],
          assets?.reference
        )
      };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [rows, p.countryField, p.timeField, p.observationIdField, p.roleField, p.timeZone, assets, language]);
  const groups = result.data?.groups || [];
  const shown = focus ? groups.filter(g => g.id === focus) : groups;
  const boxes = shown.flatMap(g => (g.country.shape ? [g.country.shape.focusBounds || g.country.shape.bounds] : []));
  const x = boxes.length ? Math.min(...boxes.map(b => b[0])) : -180;
  const y = boxes.length ? Math.min(...boxes.map(b => b[1])) : -85;
  const w = boxes.length ? Math.max(8, Math.max(...boxes.map(b => b[2])) - x) : 360;
  const h = boxes.length ? Math.max(5, Math.max(...boxes.map(b => b[3])) - y) : 170;
  const date = (time: number) => new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short', timeZone: p.timeZone || 'UTC' }).format(time);
  const name = (g: (typeof groups)[number]) => (g.country.shape ? countryName(g.country.shape, language) : g.country.name);
  return (
    <RecordFrame
      title={component.content}
      titleIcon="Map"
      loading={(!preview && query.loading) || !assets}
      error={
        assets?.error
          ? t('workbench.mapLoadFailed')
          : result.error
            ? t('countryHistory.invalid')
            : !preview && !query.exists
              ? t('workbench.bindingMissing')
              : query.error
      }
      empty={!rows.length}
      emptyText={t('countryHistory.empty')}
      sample={preview}
    >
      <div className="apb-country-history-meta">
        <span>{t('countryHistory.countries', { count: groups.length })}</span>
        <span>{t('countryHistory.observations', { count: result.data?.observations || 0 })}</span>
        <span>{p.timeZone || 'UTC'}</span>
      </div>
      {query.truncated && (
        <p role="status" className="apb-country-history-notice">
          {t('countryHistory.truncated')}
        </p>
      )}
      {!!result.data?.invalid && <p role="status">{t('countryHistory.invalidRows', { count: result.data.invalid })}</p>}
      {!!result.data?.unknown && <p role="status">{t('countryHistory.unknown', { count: result.data.unknown })}</p>}
      <div className="apb-country-history-layout">
        <div className="apb-country-map" style={{ height: Math.max(200, Math.min(800, Number(p.mapHeight) || 310)) }}>
          <svg viewBox={`${x - w * 0.12} ${y - h * 0.12} ${w * 1.24} ${h * 1.24}`} role="img" aria-label={t('workbench.countryMap')}>
            {assets?.shapes.map(shape => {
              const group = shown.find(g => g.id === shape.id);
              return (
                <path
                  key={shape.id}
                  d={shape.path}
                  stroke="var(--apb-map-stroke,#fff)"
                  strokeWidth="0.65"
                  vectorEffect="non-scaling-stroke"
                  fill={group ? 'var(--apb-country-1,#167f92)' : 'var(--apb-map-land,#e3e9ef)'}
                >
                  <title>
                    {countryName(shape, language)}
                    {group ? ` · ${t('countryHistory.observations', { count: group.count })}` : ''}
                  </title>
                </path>
              );
            })}
          </svg>
        </div>
        <div className="apb-country-history-list">
          <table>
            <caption className="sr-only">{t('countryHistory.countryTimeline')}</caption>
            <thead>
              <tr>
                <th>{t('countryHistory.country')}</th>
                <th>{t('countryHistory.count')}</th>
                <th>{t('countryHistory.period')}</th>
              </tr>
            </thead>
            <tbody>
              {groups.map(g => (
                <tr key={g.id}>
                  <td>
                    <button type="button" aria-pressed={focus === g.id} onClick={() => setFocus(focus === g.id ? '' : g.id)}>
                      {name(g)}
                    </button>
                    {g.roles.length > 0 && <small>{g.roles.map(role => resolveI18n(role, t)).join(' · ')}</small>}
                  </td>
                  <td>{new Intl.NumberFormat(language).format(g.count)}</td>
                  <td>
                    <time dateTime={new Date(g.first).toISOString()}>{date(g.first)}</time>
                    <span> – </span>
                    <time dateTime={new Date(g.last).toISOString()}>{date(g.last)}</time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="apb-source-notice">{t('countryHistory.scope')}</p>
    </RecordFrame>
  );
}
