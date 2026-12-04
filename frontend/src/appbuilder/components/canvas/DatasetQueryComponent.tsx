import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Database, Search, AlertTriangle, RefreshCw } from 'lucide-react';
import { executeDatasetQuery, fetchDatasetDetails } from '../../utils/datasetService';
import { DatasetColumn, DatasetMetric } from '../../types';

interface DatasetQueryComponentProps {
  datasetId: string;
  query: string;
  onQueryChange: (query: string) => void;
  onColumnsLoaded: (columns: DatasetColumn[]) => void;
  onMetricsLoaded?: (metrics: DatasetMetric[]) => void;
  readOnly?: boolean;
}

export const DatasetQueryComponent: React.FC<DatasetQueryComponentProps> = ({
  datasetId,
  query,
  onQueryChange,
  onColumnsLoaded,
  onMetricsLoaded,
  readOnly = false
}) => {
  const { t } = useTranslation();
  const [columns, setColumns] = useState<DatasetColumn[]>([]);
  const [metrics, setMetrics] = useState<DatasetMetric[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<any[]>([]);
  const [previewColumns, setPreviewColumns] = useState<string[]>([]);
  const [showPreview, setShowPreview] = useState(false);
  
  const loadDatasetDetails = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      
      const details = await fetchDatasetDetails(datasetId);
      
      setColumns(details.columns || []);
      setMetrics(details.metrics || []);
      
      if (onColumnsLoaded) {
        onColumnsLoaded(details.columns || []);
      }
      
      // Callback with the loaded metrics
      if (onMetricsLoaded) {
        onMetricsLoaded(details.metrics || []);
      }
      
    } catch (error) {
      console.error("Error loading dataset details:", error);
      setError(error instanceof Error
        ? error.message
        : t('editor.datasetDetailsFailed', { defaultValue: 'The dataset details could not be loaded' }));
    } finally {
      setLoading(false);
    }
  }, [datasetId, onColumnsLoaded, onMetricsLoaded]);

  // Load the dataset details when the id changes
  useEffect(() => {
    if (datasetId) {
      loadDatasetDetails();
    }
  }, [datasetId, loadDatasetDetails]);
  
  // Load the query preview
  const loadQueryPreview = async () => {
    if (!datasetId || !query.trim()) return;
    
    try {
      setLoading(true);
      setError(null);
      
      const result = await executeDatasetQuery(datasetId, query);
      
      setPreviewColumns(result.columns || []);
      setPreviewData(result.data || []);
      setShowPreview(true);
    } catch (error) {
      console.error("Error executing query:", error);
      setError(error instanceof Error
        ? error.message
        : t('editor.queryRunFailed', { defaultValue: 'The query could not be run' }));
    } finally {
      setLoading(false);
    }
  };
  
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      gap: '16px',
      width: '100%'
    }}>
      {/* Dataset-Info */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '8px 12px',
        backgroundColor: 'var(--apb-surface-alt, #f3f4f6)',
        borderRadius: 'var(--apb-radius-sm)',
        fontSize: '14px',
        color: 'var(--apb-text, #4a5058)'
      }}>
        <Database size={16} />
        <div>{t('editor.datasetLabel', { defaultValue: 'Dataset: {{name}}', name: datasetId })}</div>
      </div>
      
      {/* Columns and metrics */}
      <div style={{
        display: 'flex',
        gap: '16px'
      }}>
        {/* Columns */}
        <div style={{
          flex: '1',
          border: '1px solid var(--apb-border, #e8e9ec)',
          borderRadius: 'var(--apb-radius-sm)',
          padding: '8px'
        }}>
          <div style={{
            fontSize: '12px',
            fontWeight: '500',
            color: 'var(--apb-text, #4a5058)',
            marginBottom: '8px'
          }}>
            {t('editor.availableColumns', { defaultValue: "Available columns" })}
          </div>
          {loading ? (
            <div style={{ padding: '8px', color: 'var(--apb-muted, #656c7a)', fontSize: '14px' }}>
              {t('editor.loading', { defaultValue: 'Loading...' })}
            </div>
          ) : (
            <div style={{
              maxHeight: '150px',
              overflowY: 'auto',
              fontSize: '14px'
            }}>
              {columns.length === 0 ? (
                <div style={{ padding: '8px', color: 'var(--apb-muted, #656c7a)' }}>
                  {t('table.noColumnsAvailable', { defaultValue: "No columns available" })}
                </div>
              ) : (
                <table style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontSize: '14px'
                }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'left', padding: '4px' }}>{t('builder.colName', { defaultValue: 'Name' })}</th>
                      <th style={{ textAlign: 'left', padding: '4px' }}>{t('editor.type', { defaultValue: 'Type' })}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {columns.map((column, index) => (
                      <tr key={index} style={{
                        borderTop: '1px solid #f3f4f6'
                      }}>
                        <td style={{ padding: '4px', fontFamily: 'monospace' }}>
                          {column.name}
                        </td>
                        <td style={{ padding: '4px', color: 'var(--apb-muted, #656c7a)' }}>
                          {column.type}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
        
        {/* Metriken */}
        <div style={{
          flex: '1',
          border: '1px solid var(--apb-border, #e8e9ec)',
          borderRadius: 'var(--apb-radius-sm)',
          padding: '8px'
        }}>
          <div style={{
            fontSize: '12px',
            fontWeight: '500',
            color: 'var(--apb-text, #4a5058)',
            marginBottom: '8px'
          }}>
            {t('editor.availableMetrics', { defaultValue: "Available measures" })}
          </div>
          {loading ? (
            <div style={{ padding: '8px', color: 'var(--apb-muted, #656c7a)', fontSize: '14px' }}>
              {t('editor.loading', { defaultValue: 'Loading...' })}
            </div>
          ) : (
            <div style={{
              maxHeight: '150px',
              overflowY: 'auto',
              fontSize: '14px'
            }}>
              {metrics.length === 0 ? (
                <div style={{ padding: '8px', color: 'var(--apb-muted, #656c7a)' }}>
                  {t('editor.noMetrics', { defaultValue: "No measures available" })}
                </div>
              ) : (
                <table style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontSize: '14px'
                }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'left', padding: '4px' }}>{t('builder.colName', { defaultValue: 'Name' })}</th>
                      <th style={{ textAlign: 'left', padding: '4px' }}>{t('editor.expression', { defaultValue: 'Expression' })}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.map((metric, index) => (
                      <tr key={index} style={{
                        borderTop: '1px solid #f3f4f6'
                      }}>
                        <td style={{ padding: '4px', fontFamily: 'monospace' }}>
                          {metric.name}
                        </td>
                        <td style={{ padding: '4px', color: 'var(--apb-muted, #656c7a)', fontFamily: 'monospace' }}>
                          {metric.expression}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>
      
      {/* Query editor */}
      <div style={{
        border: '1px solid var(--apb-border, #e8e9ec)',
        borderRadius: 'var(--apb-radius-sm)',
        padding: '12px'
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '8px'
        }}>
          <div style={{
            fontSize: '12px',
            fontWeight: '500',
            color: 'var(--apb-text, #4a5058)'
          }}>
            {t('editor.sqlQuery', { defaultValue: 'SQL query' })}
          </div>
          {!readOnly && (
            <button
              onClick={loadQueryPreview}
              disabled={loading || !query.trim()}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 8px',
                backgroundColor: loading ? '#f3f4f6' : '#3a6bbd',
                color: loading ? '#656c7a' : 'white',
                border: 'none',
                borderRadius: 'var(--apb-radius-sm)',
                fontSize: '12px',
                cursor: loading ? 'not-allowed' : 'pointer'
              }}
            >
              {loading ? (
                <RefreshCw size={14} style={{ animation: 'spin 1s linear infinite' }} />
              ) : (
                <Search size={14} />
              )}
              {t('editor.preview', { defaultValue: 'Preview' })}
            </button>
          )}
        </div>
        <textarea 
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="SELECT * FROM ..."
          readOnly={readOnly}
          style={{
            width: '100%',
            padding: '8px',
            border: '1px solid var(--apb-border, #e8e9ec)',
            borderRadius: 'var(--apb-radius-sm)',
            fontFamily: 'monospace',
            fontSize: '14px',
            minHeight: '80px',
            resize: 'vertical',
            backgroundColor: readOnly ? 'var(--apb-surface-alt, #f3f4f6)' : 'var(--apb-surface, #ffffff)',
            color: 'var(--apb-text, #4a5058)'
          }}
        />
      </div>
      
      {/* Error message */}
      {error && (
        <div style={{
          padding: '8px 12px',
          backgroundColor: '#fdf3f3',
          border: '1px solid #fecaca',
          borderRadius: 'var(--apb-radius-sm)',
          color: '#c02f2f',
          fontSize: '14px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <AlertTriangle size={16} />
          {error}
        </div>
      )}
      
      {/* Query preview */}
      {showPreview && previewColumns.length > 0 && (
        <div style={{
          border: '1px solid var(--apb-border, #e8e9ec)',
          borderRadius: 'var(--apb-radius-sm)',
          overflow: 'auto',
          maxHeight: '300px'
        }}>
          <div style={{
            padding: '8px 12px',
            backgroundColor: 'var(--apb-surface-alt, #f3f4f6)',
            borderBottom: '1px solid var(--apb-border, #e8e9ec)',
            fontSize: '12px',
            fontWeight: '500',
            color: 'var(--apb-text, #4a5058)'
          }}>
            {t('editor.resultPreview', { defaultValue: 'Result preview ({{n}} rows)', n: previewData.length })}
          </div>
          
          <table style={{ 
            width: '100%', 
            borderCollapse: 'collapse', 
            fontSize: '14px'
          }}>
            <thead>
              <tr style={{ 
                color: 'var(--apb-text, #4a5058)', backgroundColor: 'var(--apb-surface-alt, #f3f4f6)', 
                fontWeight: 'bold',
                textAlign: 'left'
              }}>
                {previewColumns.map((column, index) => (
                  <th key={index} style={{ 
                    padding: '8px 12px', 
                    borderBottom: '1px solid var(--apb-border, #e8e9ec)'
                  }}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {previewData.length === 0 ? (
                <tr>
                  <td 
                    colSpan={previewColumns.length}
                    style={{ 
                      padding: '12px', 
                      textAlign: 'center',
                      color: 'var(--apb-muted, #656c7a)'
                    }}
                  >
                    {t('editor.noDataFound', { defaultValue: "No data found" })}
                  </td>
                </tr>
              ) : (
                previewData.slice(0, 10).map((row, rowIndex) => (
                  <tr key={rowIndex} style={{ 
                    borderBottom: '1px solid var(--apb-border, #e8e9ec)',
                    backgroundColor: rowIndex % 2 === 0 ? 'var(--apb-surface, #ffffff)' : 'var(--apb-surface-sunken, #f9fafb)',
                    color: 'var(--apb-text, #4a5058)'
                  }}>
                    {previewColumns.map((column, colIndex) => (
                      <td key={colIndex} style={{ padding: '8px 12px' }}>
                        {row[column] != null ? String(row[column]) : ''}
                      </td>
                    ))}
                  </tr>
                ))
              )}
              {previewData.length > 10 && (
                <tr>
                  <td 
                    colSpan={previewColumns.length}
                    style={{ 
                      padding: '8px 12px', 
                      textAlign: 'center',
                      fontStyle: 'italic',
                      color: 'var(--apb-muted, #656c7a)',
                      backgroundColor: 'var(--apb-surface-sunken, #f9fafb)'
                    }}
                  >
                    {t('editor.moreRows', { defaultValue: '... and {{n}} more rows (10 shown at most)', n: previewData.length - 10 })}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
