import React from 'react';
import { useTranslation } from 'react-i18next';
import { Activity, RefreshCw, AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import { ComponentModule, ComponentRenderProps, WIDGET_TITLE_FIELD } from '../registry';
import { QueryMonitorProperties } from './QueryMonitorProperties';
import { useAppBuilderStore } from '../../store';

/**
 * Query monitor: shows all of the page's named page queries with status, last run time (ms), row count and
 * errors. Slow queries (>1s) are marked yellow, very slow ones (>3s) red.
 */
const QueryMonitorComponent: React.FC<ComponentRenderProps> = ({ component, editMode, onClick }) => {
  const { t } = useTranslation();
  const pageQueries = useAppBuilderStore((state: any) => state.pageQueries ?? {});
  const queryStates = useAppBuilderStore((state: any) => state.queryStates ?? {});
  const runPageQuery = useAppBuilderStore((state: any) => state.runPageQuery);

  const slowMs = Number(component.properties?.slowThresholdMs ?? 1000);
  const verySlowMs = Number(component.properties?.verySlowThresholdMs ?? 3000);
  const names = Object.keys(pageQueries);

  const durationColor = (ms?: number, error?: string) => {
    if (error) return 'var(--cs-danger-ink)';
    if (ms === undefined) return 'var(--apb-placeholder)';
    if (ms >= verySlowMs) return 'var(--cs-danger-ink)';
    if (ms >= slowMs) return 'var(--cs-warn-ink)';
    return 'var(--cs-ok-ink)';
  };

  return (
    <div
      onClick={editMode ? onClick : undefined}
      style={{
        backgroundColor: 'var(--apb-surface, #ffffff)',
        border: '1px solid var(--apb-border, #e8e9ec)',
        borderRadius: 'var(--apb-radius)',
        padding: '14px',
        cursor: editMode ? 'pointer' : 'default'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px' }}>
        <Activity size={15} style={{ color: 'var(--apb-primary, #2f5ba8)' }} />
        <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--apb-heading, #16181d)' }}>{component.content || 'Query-Monitor'}</span>
        <span style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>({names.length} Queries)</span>
      </div>

      {names.length === 0 ? (
        <div style={{ fontSize: '12px', color: 'var(--apb-muted, #656c7a)', textAlign: 'center', padding: '12px 0' }}>
          {t('widget.querymonitor.noQueries', { defaultValue: 'This page has no named queries.' })}
        </div>
      ) : (
        <table style={{ width: '100%', fontSize: '12px', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ textAlign: 'left', color: 'var(--apb-muted, #656c7a)', borderBottom: '1px solid var(--apb-border, #e8e9ec)' }}>
              <th style={{ padding: '4px 6px' }}>{t('queryMonitor.query', { defaultValue: 'Query' })}</th>
              <th style={{ padding: '4px 6px' }}>{t('builder.colStatus', { defaultValue: 'Status' })}</th>
              <th style={{ padding: '4px 6px', textAlign: 'right' }}>{t('queryMonitor.duration', { defaultValue: 'Duration' })}</th>
              <th style={{ padding: '4px 6px', textAlign: 'right' }}>{t('widget.rows', { defaultValue: 'Rows' })}</th>
              <th style={{ padding: '4px 6px', textAlign: 'right' }}>{t('widget.querymonitor.runs', { defaultValue: 'Runs' })}</th>
              <th style={{ padding: '4px 6px' }}></th>
            </tr>
          </thead>
          <tbody>
            {names.map(name => {
              const state: any = queryStates[name] ?? {};
              const running = Boolean(state.isLoading);
              const derived = pageQueries[name]?.derive;
              return (
                <React.Fragment key={name}>
                  <tr style={{ borderBottom: '1px solid var(--apb-border-row)' }}>
                    <td style={{ padding: '5px 6px', fontFamily: 'monospace', color: 'var(--apb-heading, #16181d)' }}>
                      {name}
                      {derived ? (
                        <span style={{ display: 'block', fontSize: 11, fontFamily: 'sans-serif' }}>
                          {t('pageQueries.derivedFrom', { defaultValue: 'From {{name}}', name: derived.from })}
                        </span>
                      ) : null}
                    </td>
                    <td style={{ padding: '5px 6px' }}>
                      {running ? (
                        <span style={{ color: 'var(--cs-accent)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                          <Clock size={11} />{' '}
                          {state.phase === 'queued'
                            ? t('widget.querymonitor.queued', { defaultValue: 'queued…' })
                            : t('widget.querymonitor.running', { defaultValue: 'running…' })}
                        </span>
                      ) : state.error ? (
                        <span style={{ color: 'var(--cs-danger-ink)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                          <AlertTriangle size={11} /> {t('widget.error', { defaultValue: 'Error' })}
                        </span>
                      ) : state.lastRun ? (
                        <span style={{ color: 'var(--cs-ok-ink)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                          <CheckCircle2 size={11} /> OK
                        </span>
                      ) : (
                        <span style={{ color: 'var(--apb-muted, #656c7a)' }}>–</span>
                      )}
                    </td>
                    <td style={{ padding: '5px 6px', textAlign: 'right', fontWeight: 600, color: durationColor(state.durationMs, state.error) }}>
                      {!derived && state.durationMs !== undefined ? `${state.durationMs} ms` : '–'}
                      {!derived && state.queueMs > 0 ? (
                        <span style={{ display: 'block', fontSize: 11 }}>
                          {t('widget.querymonitor.queueTime', { defaultValue: 'Queue: {{ms}} ms', ms: state.queueMs })}
                        </span>
                      ) : null}
                      {state.traceId ? (
                        <span title={state.traceId} style={{ display: 'block', fontSize: 11, wordBreak: 'break-all' }}>
                          Trace: {state.traceId}
                        </span>
                      ) : null}
                    </td>
                    <td style={{ padding: '5px 6px', textAlign: 'right', color: 'var(--apb-text, #4a5058)' }}>
                      {state.rowCount !== undefined ? state.rowCount : '–'}
                    </td>
                    <td style={{ padding: '5px 6px', textAlign: 'right', color: 'var(--apb-muted, #656c7a)' }}>{derived ? '–' : (state.runCount ?? 0)}</td>
                    <td style={{ padding: '5px 6px', textAlign: 'right' }}>
                      <button
                        disabled={editMode || running}
                        onClick={() => runPageQuery?.(name, { force: true })}
                        title={t('widget.querymonitor.rerun', { defaultValue: 'Run the query again' })}
                        style={{ border: 'none', background: 'none', cursor: editMode ? 'default' : 'pointer', color: 'var(--apb-primary, #2f5ba8)' }}
                      >
                        <RefreshCw size={12} className={running ? 'animate-spin' : undefined} />
                      </button>
                    </td>
                  </tr>
                  {state.error && (
                    <tr>
                      <td colSpan={6} style={{ padding: '2px 6px 8px', color: 'var(--cs-danger-ink)', fontSize: '11px' }}>
                        {String(state.error)}
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
};

export const QueryMonitorModule: ComponentModule = {
  type: 'querymonitor',
  icon: React.createElement(Activity, { size: 20 }),
  label: 'Query monitor',
  category: 'Data',

  render: props => React.createElement(QueryMonitorComponent, props),
  renderProperties: props => React.createElement(QueryMonitorProperties, props),
  sectionedProperties: true,
  contentField: WIDGET_TITLE_FIELD,

  createNew: () => ({
    id: `querymonitor-${Date.now()}`,
    type: 'querymonitor',
    content: 'Query monitor',
    properties: { slowThresholdMs: 1000, verySlowThresholdMs: 3000 }
  })
};
