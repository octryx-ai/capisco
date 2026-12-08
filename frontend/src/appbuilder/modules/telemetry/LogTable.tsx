import React from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { cellOf, fieldLabel, highlight, logTime, severityTone, type LogRow } from './logModel';

interface Props {
  rows: LogRow[];
  columns: string[];
  search: string;
  selected: number | null;
  onSelect: (index: number) => void;
  onRemoveColumn?: (field: string) => void;
  anchor?: (row: LogRow) => boolean;
}

/** Log lines as a dense table: a severity stripe, time, level, service, chosen columns and the message. */
export const LogTable: React.FC<Props> = ({ rows, columns, search, selected, onSelect, onRemoveColumn, anchor }) => {
  const { t } = useTranslation();
  const template = `9.5em 4.6em minmax(6em, 10em) ${columns.map(() => 'minmax(5em, 11em)').join(' ')} minmax(0, 1fr)`;
  return (
    <div className="apb-tel-rows" role="table" aria-label={t('widget.telemetry.logs', { defaultValue: 'Logs' })}>
      <div className="apb-tel-row is-head" role="row" style={{ gridTemplateColumns: template }}>
        <span role="columnheader">{t('widget.telemetry.time', { defaultValue: 'Time' })}</span>
        <span role="columnheader">{t('widget.telemetry.level', { defaultValue: 'Level' })}</span>
        <span role="columnheader">{t('widget.telemetry.service', { defaultValue: 'Service' })}</span>
        {columns.map((c) => (
          <span key={c} role="columnheader" className="apb-tel-colhead">
            {fieldLabel(c)}
            {onRemoveColumn && (
              <button type="button" onClick={() => onRemoveColumn(c)} aria-label={t('widget.telemetry.removeColumn', { defaultValue: 'Remove column {{name}}', name: c })}>
                <X size={11} />
              </button>
            )}
          </span>
        ))}
        <span role="columnheader">{t('widget.telemetry.message', { defaultValue: 'Message' })}</span>
      </div>
      {rows.map((row, i) => {
        const tone = severityTone(row.severity);
        return (
          <div key={`${row.time}-${row.span_id || ''}-${i}`} role="row" tabIndex={0} aria-selected={selected === i}
            className={`apb-tel-row is-${tone}${selected === i ? ' is-selected' : ''}${anchor?.(row) ? ' is-anchor' : ''}`}
            style={{ gridTemplateColumns: template }} onClick={() => onSelect(i)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(i); } }}>
            <span role="cell" className="apb-tel-time">{logTime(row.time)}</span>
            <span role="cell" className={`apb-tel-sev is-${tone}`}>{row.severity || '–'}</span>
            <span role="cell" className="apb-tel-svc">{row.service}</span>
            {columns.map((c) => <span key={c} role="cell" className="apb-tel-cell">{cellOf(row, c)}</span>)}
            <span role="cell" className="apb-tel-msg">
              {highlight(String(row.body ?? ''), search).map((part, j) => (part.hit ? <mark key={j}>{part.text}</mark> : <span key={j}>{part.text}</span>))}
            </span>
          </div>
        );
      })}
    </div>
  );
};
