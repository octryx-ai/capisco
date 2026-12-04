import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2, X } from 'lucide-react';
import { clearDebugEntries, DebugEntry, getDebugEntries } from '../../utils/debugLog';
import { useAppBuilderStore } from '../../store';

const SOURCE_COLORS: Record<string, string> = {
  query: '#2f5ba8',
  event: '#70478c',
  binding: '#a2670f',
  workflow: '#0d9488'
};

const fmtTime = (ts: number): string => new Date(ts).toLocaleTimeString();

export const DebugConsole: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'log' | 'queries'>('log');
  const [entries, setEntries] = useState<DebugEntry[]>(() => getDebugEntries());
  const pageQueries = useAppBuilderStore((s: any) => s.pageQueries ?? {});
  const getQueryState = useAppBuilderStore((s: any) => s.getQueryState);
  const [, setTick] = useState(0);

  useEffect(() => {
    const refresh = () => { setEntries(getDebugEntries()); setTick((n) => n + 1); };
    document.addEventListener('appbuilder-debug-log', refresh);
    const interval = setInterval(() => setTick((n) => n + 1), 2000);
    return () => {
      document.removeEventListener('appbuilder-debug-log', refresh);
      clearInterval(interval);
    };
  }, []);

  const errorCount = entries.filter((e) => e.severity === 'error').length;

  return (
    <div className="ab-console">
      <div className="ab-console-head">
        <button type="button" className="ab-console-tab" data-active={tab === 'log' || undefined} onClick={() => setTab('log')}>
          {t('debug.log', { defaultValue: 'Log' })}
          {errorCount > 0 ? t('debug.errorCount', { defaultValue: ' ({{count}} errors)', count: errorCount }) : ''}
        </button>
        <button type="button" className="ab-console-tab" data-active={tab === 'queries' || undefined} onClick={() => setTab('queries')}>
          {t('debug.queriesCount', { defaultValue: 'Queries ({{n}})', n: Object.keys(pageQueries).length })}
        </button>
        <div style={{ flex: 1 }} />
        <button
          type="button"
          className="ab-btn ab-btn-icon"
          style={{ width: 24, height: 24, border: 0, background: 'transparent' }}
          onClick={clearDebugEntries}
          title={t('debug.clearLog', { defaultValue: 'Clear the log' })}
        >
          <Trash2 size={13} />
        </button>
        <button
          type="button"
          className="ab-btn ab-btn-icon"
          style={{ width: 24, height: 24, border: 0, background: 'transparent' }}
          onClick={onClose}
          title={t('debug.close', { defaultValue: 'Close the console' })}
        >
          <X size={14} />
        </button>
      </div>

      <div className="ab-console-body">
        {tab === 'log' && (
          entries.length === 0 ? (
            <div style={{ padding: '16px', color: 'var(--apb-muted)', textAlign: 'center' }}>
              {t('debug.empty', { defaultValue: 'No entries yet - queries, events and binding errors appear here.' })}
            </div>
          ) : (
            [...entries].reverse().map((entry) => (
              <div key={entry.id} className="ab-log-row" data-error={entry.severity === 'error' || undefined}>
                <span style={{ color: 'var(--apb-muted)', whiteSpace: 'nowrap' }}>{fmtTime(entry.ts)}</span>
                <span
                  className="ab-log-source"
                  style={{ backgroundColor: SOURCE_COLORS[entry.source] || '#656c7a', color: '#ffffff' }}
                >
                  {entry.source}
                </span>
                <span className="ab-log-title">{entry.title}</span>
                <span
                  style={{ color: 'var(--apb-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}
                  title={entry.detail}
                >
                  {entry.detail}
                </span>
                {entry.durationMs !== undefined && (
                  <span style={{ color: entry.durationMs > 1000 ? 'var(--cs-warn)' : 'var(--apb-muted)', whiteSpace: 'nowrap' }}>
                    {entry.durationMs} ms
                  </span>
                )}
              </div>
            ))
          )
        )}

        {tab === 'queries' && (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--apb-border)', textAlign: 'left', color: 'var(--apb-muted)' }}>
                <th style={{ padding: '5px 10px', fontWeight: 500 }}>{t('queryMonitor.query', { defaultValue: 'Query' })}</th>
                <th style={{ padding: '5px 10px', fontWeight: 500 }}>{t('debug.runs', { defaultValue: 'Runs' })}</th>
                <th style={{ padding: '5px 10px', fontWeight: 500 }}>{t('queryMonitor.duration', { defaultValue: 'Duration' })}</th>
                <th style={{ padding: '5px 10px', fontWeight: 500 }}>{t('debug.rows', { defaultValue: 'Rows' })}</th>
                <th style={{ padding: '5px 10px', fontWeight: 500 }}>{t('debug.lastRun', { defaultValue: 'Last run' })}</th>
                <th style={{ padding: '5px 10px', fontWeight: 500 }}>{t('builder.colStatus', { defaultValue: 'Status' })}</th>
              </tr>
            </thead>
            <tbody>
              {Object.keys(pageQueries).map((name) => {
                const qs: any = typeof getQueryState === 'function' ? getQueryState(name) : undefined;
                return (
                  <tr key={name} style={{ borderBottom: '1px solid var(--apb-border-row)' }}>
                    <td style={{ padding: '5px 10px', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', color: 'var(--apb-heading)' }}>{name}</td>
                    <td style={{ padding: '5px 10px' }}>{qs?.runCount ?? 0}</td>
                    <td style={{ padding: '5px 10px', color: (qs?.durationMs ?? 0) > 1000 ? 'var(--cs-warn)' : undefined }}>
                      {qs?.durationMs !== undefined ? `${qs.durationMs} ms` : '–'}
                    </td>
                    <td style={{ padding: '5px 10px' }}>{qs?.rowCount ?? '–'}</td>
                    <td style={{ padding: '5px 10px', color: 'var(--apb-muted)' }}>
                      {qs?.lastRun ? new Date(qs.lastRun).toLocaleTimeString() : '–'}
                    </td>
                    <td style={{ padding: '5px 10px' }}>
                      {qs?.error
                        ? <span style={{ color: 'var(--cs-danger)' }} title={qs.error}>{t('debug.errors', { defaultValue: 'Errors' })}</span>
                        : qs?.isLoading
                          ? <span style={{ color: 'var(--cs-warn)' }}>{t('debug.loading', { defaultValue: 'loading…' })}</span>
                          : <span style={{ color: 'var(--cs-ok)' }}>ok</span>}
                    </td>
                  </tr>
                );
              })}
              {Object.keys(pageQueries).length === 0 && (
                <tr>
                  <td colSpan={6} style={{ padding: '16px', color: 'var(--apb-muted)', textAlign: 'center' }}>
                    {t('debug.noPageQueries', { defaultValue: 'No page queries defined.' })}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default DebugConsole;
