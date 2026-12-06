import React from 'react';
import { uiLocale } from '../../utils/intlLocale';
import { CountryValue } from '../../appbuilder/components/country/CountryValue';
import { statusLevel } from '../../appbuilder/modules/graph/graphPresets';
import type { ConceptPath, PropertyKind } from './objectTypes';

/** A property value shown by its kind: times and amounts in the reader's locale, status as a chip. */
export const formatObjectValue = (value: unknown, kind: PropertyKind): string => {
  if (value === null || value === undefined || value === '') return '–';
  if (kind === 'TIME') {
    const date = new Date(typeof value === 'number' ? value : String(value));
    if (!Number.isNaN(date.getTime())) {
      const dateOnly = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
      return dateOnly ? date.toLocaleDateString(uiLocale()) : date.toLocaleString(uiLocale(), { dateStyle: 'medium', timeStyle: 'short' });
    }
  }
  if (kind === 'AMOUNT') {
    const n = typeof value === 'number' ? value : Number(value);
    if (Number.isFinite(n)) return new Intl.NumberFormat(uiLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
  }
  return String(value);
};

/** The tone of a status chip from the words of the status, as the graph's status marks read them. */
export const statusTone = (value: unknown): 'good' | 'warning' | 'critical' | 'neutral' => {
  const level = statusLevel(String(value ?? ''));
  return level === 'mark' ? 'neutral' : level;
};

/** A classified value shows its concept's label; the stored value is its tooltip. */
export const ObjectValue: React.FC<{ value: unknown; kind: PropertyKind; concept?: ConceptPath | null }> = ({ value, kind, concept }) => {
  const named = concept?.path[concept.path.length - 1]?.label;
  if (named && kind !== 'STATUS') return <span title={String(value)}>{named}</span>;
  const text = formatObjectValue(value, kind);
  if (text === '–') return <span className="obj-muted">–</span>;
  if (kind === 'STATUS') return <span className={`obj-chip obj-chip--${statusTone(value)}`}>{text}</span>;
  if (kind === 'COUNTRY') return <CountryValue value={value} />;
  if (kind === 'KEY') return <code>{text}</code>;
  if (kind === 'AMOUNT') return <span className="obj-num">{text}</span>;
  return <>{text}</>;
};
