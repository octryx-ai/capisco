import React, { useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { shallow } from 'zustand/shallow';
import { Database, ChevronDown, ChevronUp, Play, RefreshCw, Loader2, AlertCircle } from 'lucide-react';

import { useAppBuilderStore } from '../../store';
import { QueryEditor } from '../QueryEditor';

const MIN_PANEL_HEIGHT = 200;
const MAX_PANEL_HEIGHT = 600;

const formatDateTime = (iso?: string) => {
  if (!iso) {
    return '';
  }
  try {
    const date = new Date(iso);
    return date.toLocaleString();
  } catch (err) {
    return iso;
  }
};

export const QueryPanel: React.FC = () => {
  const { t } = useTranslation();
  const datasets = useAppBuilderStore(state => state.datasets, shallow);

  const {
    queryPanel,
    queryRecords,
    toggleQueryPanel,
    setQueryPanelHeight,
    setQueryPanelDragging,
    selectDatasetForQuery,
    updateQueryText,
    runDatasetQuery,
    clearQueryResult
  } = useAppBuilderStore(
    state => ({
      queryPanel: state.queryPanel,
      queryRecords: state.queryRecords,
      toggleQueryPanel: state.toggleQueryPanel,
      setQueryPanelHeight: state.setQueryPanelHeight,
      setQueryPanelDragging: state.setQueryPanelDragging,
      selectDatasetForQuery: state.selectDatasetForQuery,
      updateQueryText: state.updateQueryText,
      runDatasetQuery: state.runDatasetQuery,
      clearQueryResult: state.clearQueryResult
    }),
    shallow
  );

  const selectedDatasetId = queryPanel.selectedDatasetId || (datasets.length ? datasets[0].id : null);

  useEffect(() => {
    if (!queryPanel.selectedDatasetId && datasets.length) {
      selectDatasetForQuery(datasets[0].id);
    }
  }, [datasets, queryPanel.selectedDatasetId, selectDatasetForQuery]);

  const selectedRecord = useMemo(() => {
    if (!selectedDatasetId) {
      return null;
    }
    return queryRecords[selectedDatasetId] ?? null;
  }, [queryRecords, selectedDatasetId]);

  const handleMouseMove = useCallback(
    (event: MouseEvent) => {
      if (!queryPanel.isDragging) {
        return;
      }
      const viewportHeight = window.innerHeight;
      const newHeight = Math.min(Math.max(viewportHeight - event.clientY, MIN_PANEL_HEIGHT), MAX_PANEL_HEIGHT);
      setQueryPanelHeight(newHeight);
    },
    [queryPanel.isDragging, setQueryPanelHeight]
  );

  const handleMouseUp = useCallback(() => {
    if (queryPanel.isDragging) {
      setQueryPanelDragging(false);
    }
  }, [queryPanel.isDragging, setQueryPanelDragging]);

  useEffect(() => {
    if (!queryPanel.isDragging) {
      return;
    }

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [queryPanel.isDragging, handleMouseMove, handleMouseUp]);

  if (datasets.length === 0) {
    return null;
  }

  const currentHeight = queryPanel.isExpanded ? queryPanel.panelHeight : 38;

  return (
    <div
      className="query-panel"
      style={{
        height: currentHeight,
        borderTop: '1px solid var(--apb-border)',
        backgroundColor: 'var(--apb-surface)',
        color: 'var(--apb-text)',
        transition: queryPanel.isDragging ? 'none' : 'height 0.15s ease',
        display: 'flex',
        flexDirection: 'column'
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: 38,
          padding: '0 10px',
          borderBottom: queryPanel.isExpanded ? '1px solid var(--apb-border)' : 'none',
          backgroundColor: 'var(--cs-surface-raised, var(--apb-surface-sunken))'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="ab-btn ab-btn-icon"
            style={{ width: 24, height: 24, border: 0, background: 'transparent' }}
            onClick={() => toggleQueryPanel()}
            aria-label={
              queryPanel.isExpanded
                ? t('queryPanel.collapse', { defaultValue: 'Collapse the panel' })
                : t('queryPanel.expand', { defaultValue: 'Expand the panel' })
            }
          >
            {queryPanel.isExpanded ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
          </button>
          <h3 style={{ margin: 0, fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--apb-muted)' }}>
            {t('queryPanel.title', { defaultValue: 'Queries' })}
          </h3>
          {selectedRecord?.lastRunAt && (
            <span style={{ fontSize: '11px', color: 'var(--apb-muted)', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
              {t('queryPanel.lastRun', { defaultValue: 'Last run: {{when}}', when: formatDateTime(selectedRecord.lastRunAt) })}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <select
            value={selectedDatasetId ?? ''}
            onChange={e => selectDatasetForQuery(e.target.value || null)}
            className="ab-select"
            style={{ width: 'auto', height: 26, padding: '0 8px', fontSize: '12px' }}
          >
            {datasets.map(dataset => (
              <option key={dataset.id} value={dataset.id}>
                {dataset.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="ab-btn ab-btn-icon"
            style={{ width: 24, height: 24, border: 0, background: 'transparent', cursor: 'row-resize' }}
            onClick={() => toggleQueryPanel(true)}
            onMouseDown={event => {
              event.preventDefault();
              setQueryPanelDragging(true);
            }}
            aria-label={t('queryPanel.resize', { defaultValue: 'Adjust the panel height' })}
          >
            <span style={{ fontSize: '14px', color: 'var(--apb-muted)' }}>⋮</span>
          </button>
        </div>
      </div>

      {queryPanel.isExpanded && (
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', gap: 12, padding: '8px 12px', borderBottom: '1px solid var(--apb-border)', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Database size={15} style={{ color: 'var(--cs-accent)' }} />
              <span style={{ fontSize: '12px', fontWeight: 500, color: 'var(--apb-heading)' }}>
                {selectedDatasetId
                  ? `Dataset: ${datasets.find(d => d.id === selectedDatasetId)?.name ?? selectedDatasetId}`
                  : t('queryPanel.noDataset', { defaultValue: 'No dataset chosen' })}
              </span>
            </div>
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="ab-btn ab-btn-primary"
                onClick={() => selectedDatasetId && runDatasetQuery(selectedDatasetId)}
                disabled={!selectedDatasetId || selectedRecord?.isRunning}
              >
                {selectedRecord?.isRunning ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                {t('queryPanel.run', { defaultValue: 'Run' })}
              </button>
              {selectedDatasetId && selectedRecord?.result && (
                <button type="button" className="ab-btn" onClick={() => clearQueryResult(selectedDatasetId)}>
                  <RefreshCw size={14} />
                  {t('queryPanel.resetResult', { defaultValue: 'Reset the result' })}
                </button>
              )}
            </div>
          </div>

          <div style={{ padding: '10px 12px', overflow: 'auto' }}>
            {selectedDatasetId && (
              <QueryEditor
                datasetId={selectedDatasetId}
                query={selectedRecord?.queryText ?? ''}
                onChange={value => updateQueryText(selectedDatasetId, value)}
                onRun={() => selectedDatasetId && runDatasetQuery(selectedDatasetId)}
              />
            )}

            {selectedRecord?.error && (
              <div
                style={{
                  marginTop: 10,
                  padding: '8px 10px',
                  borderRadius: 'var(--apb-radius-sm)',
                  border: '1px solid var(--cs-danger)',
                  backgroundColor: 'var(--apb-surface-sunken)',
                  color: 'var(--cs-danger)',
                  fontSize: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8
                }}
              >
                <AlertCircle size={15} />
                {selectedRecord.error}
              </div>
            )}

            {selectedRecord?.result && (
              <div style={{ marginTop: 12 }}>
                <h4 style={{ fontSize: '12px', fontWeight: 600, marginBottom: 6, color: 'var(--apb-heading)' }}>
                  {t('queryPanel.resultRows', { defaultValue: 'Result ({{count}} rows)', count: selectedRecord.result.rows.length })}
                </h4>
                {selectedRecord.result.rows.length === 0 ? (
                  <div style={{ fontSize: '12px', color: 'var(--apb-muted)' }}>{t('queryPanel.noRows', { defaultValue: 'No data returned.' })}</div>
                ) : (
                  <div style={{ maxHeight: 240, overflow: 'auto', border: '1px solid var(--apb-border)', borderRadius: 'var(--apb-radius-sm)' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                      <thead>
                        <tr>
                          {selectedRecord.result.columns.map(col => (
                            <th
                              key={col}
                              style={{
                                position: 'sticky',
                                top: 0,
                                backgroundColor: 'var(--apb-surface-alt)',
                                borderBottom: '1px solid var(--apb-border)',
                                textAlign: 'left',
                                padding: '6px 8px',
                                fontWeight: 600,
                                color: 'var(--apb-muted)'
                              }}
                            >
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {selectedRecord.result.rows.map((row, rowIndex) => (
                          <tr key={rowIndex}>
                            {selectedRecord.result.columns.map(col => (
                              <td
                                key={col}
                                style={{
                                  borderTop: '1px solid var(--apb-border-row)',
                                  padding: '5px 8px',
                                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                  color: 'var(--apb-heading)'
                                }}
                              >
                                {typeof row[col] === 'object' ? JSON.stringify(row[col]) : String(row[col])}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
