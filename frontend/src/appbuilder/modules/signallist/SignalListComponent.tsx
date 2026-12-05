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
  const sourcePerRow = p.sourcePlacement !== 'footer';
  const count = signals.entries.length;
  return (
    <div className={`apb-signals apb-signals-${tone}`}>
      <RecordFrame
        title={component.content}
        headerActions={
          count > 0 ? (
            <span className="apb-signal-count" title={t('workbench.entryCount', { count, defaultValue: '{{count}} entries' })}>
              {count}
            </span>
          ) : undefined
        }
        loading={data.loading}
        error={data.error || signals.error}
        empty={!data.row}
        emptyText={data.emptyText}
        sample={data.sample}
      >
        {count ? (
          <ul>
            {visible.map((entry, i) => {
              const detail = entry.detail ? resolveI18n(shown[i * 2 + 1] || entry.detail, t) : '';
              const meta = [entry.category && resolveI18n(entry.category, t), sourcePerRow && resolveI18n(entry.source, t)].filter(Boolean).join(' · ');
              return (
                <li key={i}>
                  <span className="apb-signal-icon">
                    <RecordIcon name={entry.icon} size={14} />
                  </span>
                  <div className="apb-signal-text">
                    <span className="apb-signal-title" title={translate && shown[i * 2] !== entry.title ? entry.title : undefined}>
                      {resolveI18n(shown[i * 2] || entry.title, t)}
                    </span>
                    {(detail || meta) && (
                      <p className="apb-signal-detail">
                        {detail}
                        {meta && <span className="apb-signal-meta">{detail ? ` · ${meta}` : meta}</span>}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="apb-signal-empty">{t('workbench.noSourceHints', { defaultValue: 'No entries provided by this source.' })}</p>
        )}
        {count > limit && (
          <button type="button" className="apb-show-hints" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded
              ? t('workbench.fewerHints', { defaultValue: 'Show fewer entries' })
              : t('workbench.allHints', { count, defaultValue: 'Show all {{count}} entries' })}
          </button>
        )}
        {!sourcePerRow && count > 0 && (
          <small className="apb-signal-source">
            {t('workbench.hintSource', { defaultValue: 'Source' })}: {[...new Set(signals.entries.map(e => resolveI18n(e.source, t)))].join(' · ')}
          </small>
        )}
      </RecordFrame>
    </div>
  );
}
