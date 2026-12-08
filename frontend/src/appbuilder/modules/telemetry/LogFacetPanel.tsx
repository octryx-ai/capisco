import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { fieldLabel, type Facet } from './logModel';

interface Props {
  facets: Facet[];
  include: Record<string, string[]>;
  exclude: Record<string, string[]>;
  onToggle: (field: string, value: string, exclude: boolean) => void;
}

const SHOWN = 5;

/**
 * Fields with their most frequent values: count and share as a bar; a click keeps only a value, the minus leaves it
 * out. Both write a token into the search line.
 */
export const LogFacetPanel: React.FC<Props> = ({ facets, include, exclude, onToggle }) => {
  const { t } = useTranslation();
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [all, setAll] = useState<Set<string>>(new Set());
  const flip = (set: Set<string>, key: string) => { const n = new Set(set); if (n.has(key)) n.delete(key); else n.add(key); return n; };
  return (
    <nav className="apb-tel-facets" aria-label={t('widget.telemetry.facets', { defaultValue: 'Filter by field' })}>
      {facets.map((f) => {
        const open = !closed.has(f.field);
        const total = f.values.reduce((s, v) => s + v.count, 0) || 1;
        const values = all.has(f.field) ? f.values : f.values.slice(0, SHOWN);
        return (
          <div key={f.field} className="apb-tel-facet">
            <button type="button" className="apb-tel-facet-head" aria-expanded={open} onClick={() => setClosed(flip(closed, f.field))}>
              {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}<span>{fieldLabel(f.field)}</span>
              <em>{f.values.length}</em>
            </button>
            {open && f.values.length === 0 && <span className="apb-tel-status">{t('widget.telemetry.noValues', { defaultValue: 'No values' })}</span>}
            {open && values.map((v) => {
              const on = (include[f.field] || []).includes(v.value);
              const off = (exclude[f.field] || []).includes(v.value);
              return (
                <div key={v.value} className="apb-tel-facet-row">
                  <button type="button" className={`apb-tel-facet-value${on ? ' is-on' : ''}${off ? ' is-off' : ''}`} aria-pressed={on}
                    title={v.value || '(empty)'} onClick={() => onToggle(f.field, v.value, false)}>
                    <span className="apb-tel-facet-bar" style={{ width: `${Math.max(2, (v.count / total) * 100)}%` }} aria-hidden />
                    <span className="apb-tel-facet-text">{v.value || '(empty)'}</span>
                    <span className="apb-tel-count">{v.count.toLocaleString()}</span>
                  </button>
                  <button type="button" className="apb-tel-exclude" onClick={() => onToggle(f.field, v.value, true)}
                    aria-label={t('widget.telemetry.excludeValue', { defaultValue: 'Leave out {{value}}', value: v.value || '(empty)' })}
                    title={t('widget.telemetry.exclude', { defaultValue: 'Leave out' })}>−</button>
                </div>
              );
            })}
            {open && f.values.length > SHOWN && (
              <button type="button" className="apb-tel-link" onClick={() => setAll(flip(all, f.field))}>
                {all.has(f.field) ? t('widget.telemetry.fewer', { defaultValue: 'Fewer' })
                  : t('widget.telemetry.moreValues', { defaultValue: '{{count}} more', count: f.values.length - SHOWN })}
              </button>
            )}
          </div>
        );
      })}
    </nav>
  );
};
