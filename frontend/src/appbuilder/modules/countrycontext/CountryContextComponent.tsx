import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { useRecordSource } from '../../hooks/useRecordSource';
import { loadRequiredMappingItems, subscribeMappingLists } from '../../services/mappingListCache';
import type { MappingItemDto } from '../../services/MappingListService';
import { RecordFrame } from '../RecordFrame';
import { parseRoles, resolveCountry, countryName, CountryShape } from './countryModel';
import { RecordIcon } from '../RecordIcon';
import { resolveI18n } from '../../utils/textResolve';
import { RecordSummaryComponent } from '../recordsummary/RecordSummaryComponent';
const sample = { country: 840, partner_country: 392 };
const colors = ['#167f92', '#427cb1', '#819fd0', '#8dc5c4', '#745c9e'].map((fallback, i) => `var(--apb-country-${i + 1},${fallback})`);
export function CountryContextComponent({ component, editMode }: ComponentRenderProps) {
  const { t, i18n } = useTranslation();
  const data = useRecordSource(component, editMode, sample);
  const p = component.properties || {};
  const [shapes, setShapes] = useState<CountryShape[]>([]);
  const [reference, setReference] = useState<MappingItemDto[] | undefined>();
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [focus, setFocus] = useState<number | null>(null);
  const [referenceRevision, setReferenceRevision] = useState(0);
  useEffect(() => (p.referenceListId ? subscribeMappingLists(() => setReferenceRevision(v => v + 1)) : undefined), [p.referenceListId]);
  useEffect(() => {
    let live = true;
    setLoading(true);
    setLoadError(null);
    setReference(undefined);
    Promise.all([
      import('../../assets/countries.json').then(m => m.default as CountryShape[]),
      p.referenceListId ? loadRequiredMappingItems(String(p.referenceListId)) : Promise.resolve(undefined)
    ])
      .then(([s, r]) => {
        if (live) {
          setShapes(s);
          setReference(r);
          setLoading(false);
        }
      })
      .catch(() => {
        if (live) {
          setLoadError(t('workbench.mapLoadFailed', { defaultValue: 'The country reference could not be loaded.' }));
          setLoading(false);
        }
      });
    return () => {
      live = false;
    };
  }, [p.referenceListId, t, referenceRevision]);
  useEffect(() => setFocus(null), [data.row]);
  const configured = useMemo(() => {
    try {
      return { roles: parseRoles(p.roles || '[]'), error: null };
    } catch {
      return { roles: [], error: t('workbench.rolesInvalid', { defaultValue: 'Enter a JSON list of up to eight country roles with label and field.' }) };
    }
  }, [p.roles, t]);
  const language = i18n?.resolvedLanguage || i18n?.language || 'en';
  const roles = useMemo(
    () =>
      configured.roles.map((r, i) => {
        const country = resolveCountry(data.row?.[r.field], shapes, reference);
        return {
          ...r,
          color: r.color || colors[i % colors.length],
          country: country && { ...country, name: country.shape ? countryName(country.shape, language) : country.name }
        };
      }),
    [configured.roles, data.row, shapes, reference, language]
  );
  const bounds = useMemo(() => {
    const shown = focus === null ? roles : roles.filter((_, i) => i === focus);
    const boxes = shown.flatMap(r => (r.country?.shape ? [r.country.shape.focusBounds || r.country.shape.bounds] : []));
    if (!boxes.length) return '-180 -85 360 170';
    const x = Math.min(...boxes.map(b => b[0])),
      y = Math.min(...boxes.map(b => b[1]));
    const w = Math.max(8, Math.max(...boxes.map(b => b[2])) - x),
      h = Math.max(5, Math.max(...boxes.map(b => b[3])) - y);
    return `${x - w * 0.12} ${y - h * 0.12} ${w * 1.24} ${h * 1.24}`;
  }, [roles, focus]);
  const unknown = t('workbench.countryUnknown', { defaultValue: 'Not provided or unrecognized' });
  return (
    <RecordFrame
      compact={p.density === 'compact'}
      title={component.content}
      loading={data.loading || loading}
      error={data.error || loadError || configured.error}
      empty={!data.row}
      emptyText={data.emptyText}
      sample={data.sample}
    >
      {p.displayMode !== 'list' && (
        <div className="apb-country-map" style={Number(p.mapHeight) > 0 ? { height: Math.min(800, Math.max(160, Number(p.mapHeight))) } : undefined}>
          <svg
            viewBox={bounds}
            role="img"
            aria-label={t('workbench.countryMap', { defaultValue: 'Country-level context map' })}
            preserveAspectRatio="xMidYMid meet"
          >
            {shapes.map(shape => {
              const role = roles.find((r, i) => r.country?.shape?.id === shape.id && (focus === null || focus === i));
              return (
                <path
                  key={shape.id}
                  d={shape.path}
                  fill={role?.color || 'var(--apb-map-land,#e3e9ef)'}
                  stroke="var(--apb-map-stroke,#fff)"
                  strokeWidth="0.65"
                  vectorEffect="non-scaling-stroke"
                >
                  <title>
                    {countryName(shape, language)}
                    {role ? ` · ${resolveI18n(role.label, t)}` : ''}
                  </title>
                </path>
              );
            })}
            {p.showLabels === true &&
              roles
                .filter((r, i) => r.country?.shape && (focus === null || focus === i))
                .filter((r, i, all) => all.findIndex(x => x.country?.shape?.id === r.country?.shape?.id) === i)
                .map(r => {
                  const shape = r.country!.shape!;
                  const box = shape.focusBounds || shape.bounds;
                  const iso = shape.aliases.find(code => /^[A-Z]{2}$/.test(code)) || shape.id;
                  const scale = Number(bounds.split(' ')[2]) / 400;
                  return (
                    <text
                      key={shape.id}
                      x={(box[0] + box[2]) / 2}
                      y={(box[1] + box[3]) / 2}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontSize={Math.max(0.35, scale * 12)}
                      fontWeight="700"
                      fill="var(--apb-map-label,#153450)"
                      stroke="var(--apb-map-stroke,#fff)"
                      strokeWidth={Math.max(0.04, scale * 2)}
                      paintOrder="stroke"
                      pointerEvents="none"
                    >
                      {iso}
                    </text>
                  );
                })}
          </svg>
        </div>
      )}
      <div className="apb-country-roles">
        {roles.map((r, i) => (
          <button key={r.field} type="button" aria-pressed={focus === i} onClick={() => setFocus(focus === i ? null : i)} className="apb-country-role">
            <span className="apb-role-dot" style={{ background: r.country ? r.color : '#94a3b8', color: 'var(--apb-heading, #1f2937)' }} />
            <span>
              <strong>
                {resolveI18n(r.label, t)}
                {r.source && <small> ({resolveI18n(r.source, t)})</small>}
              </strong>
              <span>
                {p.showLabels === true && r.country && <b>{r.country.shape?.aliases.find(code => /^[A-Z]{2}$/.test(code)) || r.country.code} · </b>}
                {r.country?.name || unknown}
              </span>
              {r.country && !r.country.shape && <small>{t('workbench.countryNoOutline', { defaultValue: 'No outline at this map scale' })}</small>}
            </span>
          </button>
        ))}
      </div>
      {p.fields && (
        <div className="apb-country-summary">
          <RecordSummaryComponent
            component={{
              ...component,
              id: `${component.id}-summary`,
              content: p.summaryTitle || '',
              properties: { ...p, variant: 'rows', density: 'compact' }
            }}
            editMode={editMode}
          />
        </div>
      )}
      {p.sourceNotice && (
        <p className="apb-source-notice">
          <RecordIcon name="info" />
          {resolveI18n(String(p.sourceNotice), t)}
        </p>
      )}
      <div className="apb-country-caption">
        {t('workbench.countryLevel', { defaultValue: 'Country-level context' })} ·{' '}
        <a href="https://www.naturalearthdata.com/about/terms-of-use/" target="_blank" rel="noreferrer">
          Natural Earth
        </a>
      </div>
    </RecordFrame>
  );
}
