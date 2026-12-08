import React from 'react';
import { useTranslation } from 'react-i18next';
import { attributePairs, highlight, logTime, severityTone } from './logModel';
import { GraphNodeWorkflowAction } from '../graph/GraphNodeWorkflowAction';
import type { NodeAction } from '../graph/graphNodeActions';

export interface LogRow {
  time: string;
  severity: string;
  service: string;
  body: string;
  trace_id?: string;
  span_id?: string;
  host?: string;
  attributes?: unknown;
  resource?: unknown;
}

interface Props {
  id: string;
  row: LogRow;
  search: string;
  open: boolean;
  anchor?: boolean;
  onToggle: () => void;
  onFilter?: (field: string, value: string, exclude: boolean) => void;
  onContext?: () => void;
  traceHref?: string | null;
  actions?: NodeAction[];
  children?: React.ReactNode;
}

const Pairs: React.FC<{ pairs: [string, string][]; prefix: string; onFilter?: Props['onFilter'] }> = ({ pairs, prefix, onFilter }) => {
  const { t } = useTranslation();
  if (!pairs.length) return null;
  return (
    <dl className="apb-tel-kv">
      {pairs.map(([k, v]) => (
        <React.Fragment key={k}>
          <dt>{k}</dt>
          <dd>
            {v}
            {onFilter && (
              <span className="apb-tel-kv-actions">
                <button type="button" className="apb-tel-mini" onClick={() => onFilter(prefix + k, v, false)}
                  aria-label={t('widget.telemetry.onlyThis', { defaultValue: 'Only {{key}} = {{value}}', key: k, value: v })}>+</button>
                <button type="button" className="apb-tel-mini" onClick={() => onFilter(prefix + k, v, true)}
                  aria-label={t('widget.telemetry.notThis', { defaultValue: 'Not {{key}} = {{value}}', key: k, value: v })}>−</button>
              </span>
            )}
          </dd>
        </React.Fragment>
      ))}
    </dl>
  );
};

/** One log line: time, severity, service and message; opened it shows its fields, context, trace and actions. */
export const LogLine: React.FC<Props> = ({ id, row, search, open, anchor, onToggle, onFilter, onContext, traceHref, actions, children }) => {
  const { t } = useTranslation();
  const tone = severityTone(row.severity);
  return (
    <div className={`apb-tel-line${open ? ' is-open' : ''}${anchor ? ' is-anchor' : ''}`}>
      <button type="button" className="apb-tel-line-head" aria-expanded={open} onClick={onToggle}>
        <span className="apb-tel-time">{logTime(row.time)}</span>
        <span className={`apb-tel-sev is-${tone}`}>{row.severity || '–'}</span>
        <span className="apb-tel-svc">{row.service}</span>
        <span className="apb-tel-msg">
          {highlight(String(row.body ?? ''), search).map((part, i) => (part.hit ? <mark key={i}>{part.text}</mark> : <span key={i}>{part.text}</span>))}
        </span>
      </button>
      {open && (
        <div className="apb-tel-detail">
          <Pairs prefix="" onFilter={onFilter} pairs={[
            ['severity', row.severity], ['service', row.service], ['host', row.host || '']
          ].filter(([, v]) => v) as [string, string][]} />
          <Pairs prefix="attr." onFilter={onFilter} pairs={attributePairs(row.attributes)} />
          <Pairs prefix="resource." onFilter={onFilter} pairs={attributePairs(row.resource).filter(([k]) => k !== 'host.name')} />
          {(row.trace_id || row.span_id) && (
            <dl className="apb-tel-kv">
              {row.trace_id && <><dt>trace</dt><dd>{row.trace_id}</dd></>}
              {row.span_id && <><dt>span</dt><dd>{row.span_id}</dd></>}
            </dl>
          )}
          <div className="apb-tel-actions">
            {onContext && (
              <button type="button" className="apb-tel-btn" onClick={onContext}>
                {t('widget.telemetry.context', { defaultValue: 'Lines around it' })}
              </button>
            )}
            {traceHref && (
              <a className="apb-tel-btn" href={traceHref}>{t('widget.telemetry.openTrace', { defaultValue: 'Open trace' })}</a>
            )}
            {(actions || []).map((a, i) => a.kind === 'workflow' ? (
              <GraphNodeWorkflowAction key={i} id={`${id}-action-${i}`} label={a.label} icon={a.icon}
                workflow={a.workflow!} refreshQueries={a.refreshQueries} row={row as unknown as Record<string, unknown>} />
            ) : null)}
          </div>
          {children}
        </div>
      )}
    </div>
  );
};
