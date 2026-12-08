import React from 'react';
import { useTranslation } from 'react-i18next';
import { Facet, fieldLabel } from './logModel';

interface Props {
  facets: Facet[];
  include: Record<string, string[]>;
  exclude: Record<string, string[]>;
  onInclude: (field: string, value: string) => void;
  onExclude: (field: string, value: string) => void;
}

/** Fields with their most frequent values and counts; a click keeps only a value, the minus leaves it out. */
export const LogFacetPanel: React.FC<Props> = ({ facets, include, exclude, onInclude, onExclude }) => {
  const { t } = useTranslation();
  return (
    <nav className="apb-tel-facets" aria-label={t('widget.telemetry.facets', { defaultValue: 'Filter by field' })}>
      {facets.map((f) => (
        <div key={f.field} className="apb-tel-facet">
          <h4>{fieldLabel(f.field)}</h4>
          {f.values.length === 0 && <span className="apb-tel-status">{t('widget.telemetry.noValues', { defaultValue: 'No values' })}</span>}
          {f.values.map((v) => {
            const on = (include[f.field] || []).includes(v.value);
            const off = (exclude[f.field] || []).includes(v.value);
            return (
              <div key={v.value} className="apb-tel-facet-row">
                <button type="button" className={`apb-tel-facet-value${on ? ' is-on' : ''}`} aria-pressed={on}
                  title={v.value || '(empty)'} onClick={() => onInclude(f.field, v.value)}>
                  <span style={off ? { textDecoration: 'line-through' } : undefined}>{v.value || '(empty)'}</span>
                  <span className="apb-tel-count">{v.count.toLocaleString()}</span>
                </button>
                <button type="button" className="apb-tel-exclude" onClick={() => onExclude(f.field, v.value)}
                  aria-label={t('widget.telemetry.excludeValue', { defaultValue: 'Leave out {{value}}', value: v.value || '(empty)' })}
                  title={t('widget.telemetry.exclude', { defaultValue: 'Leave out' })}>−</button>
              </div>
            );
          })}
        </div>
      ))}
    </nav>
  );
};
