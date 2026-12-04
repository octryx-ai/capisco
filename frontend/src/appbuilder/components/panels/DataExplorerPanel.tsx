import React from 'react';
import { useTranslation } from 'react-i18next';
import { PanelLeft, Database, Activity, Variable } from 'lucide-react';
import { Dataset } from '../../types';
import { useAppBuilderStore } from '../../store';
import { PageQueriesSection } from './PageQueriesSection';

interface DataExplorerPanelProps {
  datasets: Dataset[];
  onMinimize: () => void;
  onOpenStateDock?: () => void;
}

/*
 * Data & Queries Explorer (Left Activity Rail tab).
 *
 * Brings Page Queries, live query telemetry and page parameters out of the
 * bottom of Page Settings into a first-class left-rail workspace tab.
 */
export const DataExplorerPanel: React.FC<DataExplorerPanelProps> = ({
  datasets,
  onMinimize,
  onOpenStateDock
}) => {
  const { t } = useTranslation();
  const pageQueries = useAppBuilderStore((s: any) => s.pageQueries ?? {});
  const queryStates = useAppBuilderStore((s: any) => s.queryStates ?? {});
  const queryNames = Object.keys(pageQueries);

  const pageParams = typeof window !== 'undefined' && (window as any).appBuilderPageParams
    ? Object.entries((window as any).appBuilderPageParams as Record<string, unknown>)
    : [];

  return (
    <div className="ab-panel" data-testid="data-explorer-panel">
      <div className="ab-panel-head">
        <h3>
          {t('editor.dataExplorerTitle', { defaultValue: 'Data & Queries' })}
          <span style={{ marginLeft: 6, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontWeight: 500 }}>
            {queryNames.length}
          </span>
        </h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {onOpenStateDock && (
            <button
              type="button"
              className="ab-btn ab-btn-icon"
              style={{ width: 24, height: 24, border: 0, background: 'transparent' }}
              onClick={onOpenStateDock}
              title={t('editor.openLiveState', { defaultValue: 'Open Live State Browser' })}
              aria-label={t('editor.openLiveState', { defaultValue: 'Open Live State Browser' })}
            >
              <Activity size={13} />
            </button>
          )}
          <button
            type="button"
            className="ab-btn ab-btn-icon"
            style={{ width: 24, height: 24, border: 0, background: 'transparent' }}
            onClick={onMinimize}
            aria-label={t('common.close', { defaultValue: 'Close' })}
          >
            <PanelLeft size={14} />
          </button>
        </div>
      </div>

      <div className="ab-panel-body">
        {/* Live Query Telemetry */}
        {queryNames.length > 0 && (
          <div className="ab-cat">
            <h4 className="ab-cat-head">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Database size={11} />
                {t('editor.activeQueries', { defaultValue: 'Live query status' })}
              </span>
              <span className="ab-cat-count">{queryNames.length}</span>
            </h4>
            {queryNames.map((name) => {
              const qs: any = queryStates[name];
              const statusColor = qs?.error ? 'var(--cs-danger)' : qs?.isLoading ? 'var(--cs-warn)' : 'var(--cs-ok)';
              return (
                <div key={name} className="ab-data-card">
                  <div className="ab-data-card-head">
                    <span className="ab-data-name" title={name}>{name}</span>
                    <span style={{ fontSize: '11px', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', color: statusColor }}>
                      {qs?.error ? 'error' : qs?.isLoading ? 'running' : 'ready'}
                    </span>
                  </div>
                  <div className="ab-data-meta">
                    <span>{qs?.rowCount ?? 0} rows</span>
                    {qs?.durationMs !== undefined && <span>· {qs.durationMs} ms</span>}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Active URL / Page Parameters */}
        {pageParams.length > 0 && (
          <div className="ab-cat">
            <h4 className="ab-cat-head">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Variable size={11} />
                {t('editor.pageParameters', { defaultValue: 'Page parameters' })}
              </span>
              <span className="ab-cat-count">{pageParams.length}</span>
            </h4>
            {pageParams.map(([key, val]) => (
              <div key={key} className="ab-data-card">
                <div className="ab-data-card-head">
                  <span className="ab-data-name">{`\${param.${key}}`}</span>
                  <span style={{ fontSize: '11px', color: 'var(--apb-muted)', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
                    {String(val ?? '')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Full Page Queries Editor */}
        <PageQueriesSection datasets={datasets} />
      </div>
    </div>
  );
};

export default DataExplorerPanel;
