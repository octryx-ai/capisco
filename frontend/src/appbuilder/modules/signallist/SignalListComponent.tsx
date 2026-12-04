import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { useRecordSource } from '../../hooks/useRecordSource';
import { RecordFrame } from '../RecordFrame';
import { RecordIcon } from '../RecordIcon';
import { resolveI18n } from '../../utils/textResolve';
import { useContentTranslation } from '../../utils/contentTranslation';

export interface SignalBinding {
  field: string;
  title?: string;
  detailField?: string;
  icon?: string;
  category?: string;
  source?: string;
  separator?: string;
}
/** Render source text verbatim; no score thresholds, inference or HTML execution. */
export function sourceSignals(raw: unknown, row: Record<string, unknown>) {
  const bindings = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!Array.isArray(bindings) || bindings.length > 24) throw new Error('Invalid signal bindings');
  return bindings.flatMap((binding: SignalBinding) => {
    if (!binding || typeof binding.field !== 'string') throw new Error('Invalid signal field');
    const value = row[binding.field];
    if (value === undefined || value === null || value === '') return [];
    const entries = Array.isArray(value) ? value : binding.separator && typeof value === 'string' ? value.split(binding.separator) : [value];
    return entries
      .filter(
        value =>
          value !== null &&
          value !== undefined &&
          String(value).trim() !== '' &&
          (typeof value !== 'object' || (!Array.isArray(value) && ('title' in value || 'detail' in value)))
      )
      .map(value => {
        const structured = typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
        return {
          title: String(structured?.title || binding.title || structured?.detail || (structured ? '' : value)).trim(),
          detail: String(structured?.detail ?? (binding.detailField ? (row[binding.detailField] ?? '') : binding.title ? value : '')).trim(),
          source: String(structured?.source ?? binding.source ?? binding.field),
          category: String(structured?.category ?? binding.category ?? ''),
          icon: String(structured?.icon ?? binding.icon ?? 'info')
        };
      });
  });
}
const sample = { indicators: 'Sample indicator' };
export function SignalListComponent({ component, editMode }: ComponentRenderProps) {
  const { t } = useTranslation();
  const data = useRecordSource(component, editMode, sample);
  const p = component.properties || {};
  const [expanded, setExpanded] = useState(false);
  useEffect(() => setExpanded(false), [data.row, p.signals]);
  const signals = useMemo(() => {
    try {
      return { entries: sourceSignals(p.signals || '[]', data.row || {}), error: null };
    } catch {
      return { entries: [], error: t('workbench.signalsInvalid', { defaultValue: 'Configure valid source fields for the indicator list.' }) };
    }
  }, [p.signals, data.row, t]);
  const tone = ['concern', 'support'].includes(p.tone) ? p.tone : 'neutral';
  const limit = Number(p.maxVisible) > 0 ? Math.max(1, Math.min(100, Math.floor(Number(p.maxVisible)))) : signals.entries.length;
  const visible = expanded ? signals.entries : signals.entries.slice(0, limit);
  // translateContent: generated texts (AI-generated reasons or summaries) in the viewer's language - machine translated, cached.
  const translate = p.translateContent === true || p.translateContent === 'true';
  const shown = useContentTranslation(
    visible.flatMap(e => [e.title, e.detail]),
    translate
  );
  return (
    <div className={`apb-signals apb-signals-${tone}`}>
      <RecordFrame
        titleIcon={tone === 'concern' ? 'alert' : tone === 'support' ? 'check' : 'info'}
        title={component.content}
        headerActions={signals.entries.length > 0 ? <span className="apb-signal-count">{signals.entries.length}</span> : undefined}
        loading={data.loading}
        error={data.error || signals.error}
        empty={!data.row}
        emptyText={data.emptyText}
        sample={data.sample}
      >
        {signals.entries.length ? (
          <ul>
            {visible.map((entry, i) => (
              <li key={i}>
                <span className="apb-signal-icon">
                  <RecordIcon name={entry.icon} size={20} />
                </span>
                <div>
                  <strong title={translate && shown[i * 2] !== entry.title ? entry.title : undefined}>{resolveI18n(shown[i * 2] || entry.title, t)}</strong>
                  {entry.detail && <p>{resolveI18n(shown[i * 2 + 1] || entry.detail, t)}</p>}
                  <small>
                    {entry.category && (
                      <span>
                        {resolveI18n(entry.category, t)}
                        {p.sourcePlacement !== 'footer' && ' · '}
                      </span>
                    )}
                    {p.sourcePlacement !== 'footer' && resolveI18n(entry.source, t)}
                  </small>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="apb-signal-empty">{t('workbench.noSourceHints', { defaultValue: 'No entries provided by this source.' })}</p>
        )}
        {signals.entries.length > limit && (
          <button type="button" className="apb-show-hints" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded
              ? t('workbench.fewerHints', { defaultValue: 'Show fewer entries' })
              : t('workbench.allHints', { count: signals.entries.length, defaultValue: 'Show all {{count}} entries' })}
          </button>
        )}
        {p.sourcePlacement === 'footer' && !!signals.entries.length && (
          <small className="apb-signal-source">
            {t('workbench.hintSource', { defaultValue: 'Source' })}: {[...new Set(signals.entries.map(e => resolveI18n(e.source, t)))].join(' · ')}
          </small>
        )}
      </RecordFrame>
    </div>
  );
}
