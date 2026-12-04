import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { getBackendUrl } from '../utils/backend';
import { SqlCodeEditor } from './common/SqlCodeEditor';

interface QueryEditorProps {
  datasetId: string;
  query: string;
  onChange: (query: string) => void;
  onRun?: () => void;
}

export const QueryEditor: React.FC<QueryEditorProps> = ({ datasetId, query, onChange, onRun }) => {
  const { t } = useTranslation();
  const [dataInfo, setDataInfo] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  // Load the data source/dataset details when the id changes
  useEffect(() => {
    if (!datasetId) {
      setDataInfo(null);
      return;
    }

    const loadDetails = async () => {
      try {
        setLoading(true);
        // Try loading the data source first; if that fails, try the dataset
        try {
          const response = await fetch(`${getBackendUrl()}/api/datasources/${datasetId}`, { credentials: 'include' });
          if (response.ok) {
            const details = await response.json();
            setDataInfo({
              ...details,
              type: 'datasource'
            });
            return;
          }
        } catch (err) {
          console.warn('Could not fetch as datasource, trying dataset', err);
        }

        // Fallback: try it as a dataset
        const response = await fetch(`${getBackendUrl()}/api/datasets/${datasetId}`, { credentials: 'include' });
        if (!response.ok) {
          throw new Error(`Server returned status: ${response.status}`);
        }
        const details = await response.json();
        setDataInfo({
          ...details,
          type: 'dataset'
        });
      } catch (error) {
        console.error('Could not load the details:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDetails();
  }, [datasetId]);

  return (
    <div className="query-editor" style={{ marginBottom: '16px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '4px'
        }}
      >
        <label
          className="properties-label"
          style={{
            display: 'block',
            fontSize: '12px',
            fontWeight: '500',
            color: 'var(--apb-text, #4a5058)'
          }}
        >
          {t('editor.sqlQuery', { defaultValue: 'SQL query' })}
        </label>
        <button
          onClick={() => setShowHelp(!showHelp)}
          style={{
            border: 'none',
            background: 'none',
            color: '#2f5ba8',
            fontSize: '12px',
            cursor: 'pointer',
            padding: '2px 4px'
          }}
        >
          {showHelp ? t('editor.hideHelp', { defaultValue: 'Hide the help' }) : t('editor.showHelp', { defaultValue: 'Show the help' })}
        </button>
      </div>

      <SqlCodeEditor
        value={query}
        onChange={onChange}
        onRun={onRun}
        placeholder="SELECT * FROM ..."
        minHeight={132}
        ariaLabel={t('editor.sqlQuery', { defaultValue: 'SQL query' })}
      />

      {/* Note on server-side execution */}
      <div
        style={{
          fontSize: '12px',
          color: 'var(--apb-muted, #656c7a)',
          marginTop: '4px',
          fontStyle: 'italic'
        }}
      >
        {t('editor.queryServerHint', { defaultValue: 'The query runs on the server and is visible in preview mode only.' })}
      </div>

      {/* Information and guidance */}
      {showHelp && (
        <div
          style={{
            color: 'var(--apb-text, #4a5058)',
            marginTop: '16px',
            padding: '12px',
            backgroundColor: 'var(--apb-surface-sunken, #f9fafb)',
            border: '1px solid var(--apb-border, #e8e9ec)',
            borderRadius: 'var(--apb-radius-sm)',
            fontSize: '14px'
          }}
        >
          <h4 style={{ marginTop: 0, marginBottom: '8px', fontSize: '14px' }}>{t('editor.information', { defaultValue: 'Information' })}</h4>

          {loading ? (
            <div>{t('editor.loadingInformation', { defaultValue: 'Loading information...' })}</div>
          ) : !dataInfo ? (
            <div>{t('editor.noInformation', { defaultValue: 'No information available.' })}</div>
          ) : (
            <>
              <div style={{ marginBottom: '8px' }}>
                <strong>{t('editor.nameColon', { defaultValue: 'Name:' })}</strong> {dataInfo.name}
              </div>

              {dataInfo.type === 'datasource' && (
                <>
                  <div style={{ marginBottom: '8px' }}>
                    <strong>{t('editor.typeColon', { defaultValue: 'Type:' })}</strong> {dataInfo.type || t('editor.unknown', { defaultValue: 'Unknown' })}
                  </div>

                  <div style={{ marginBottom: '8px' }}>
                    <strong>{t('editor.urlColon', { defaultValue: 'URL:' })}</strong>{' '}
                    {dataInfo.url || t('editor.notAvailable', { defaultValue: 'Not available' })}
                  </div>
                </>
              )}

              {dataInfo.type === 'dataset' && dataInfo.columns && dataInfo.columns.length > 0 && (
                <div style={{ marginBottom: '8px' }}>
                  <strong>{t('editor.availableColumnsColon', { defaultValue: 'Available columns:' })}</strong>
                  <div
                    style={{
                      color: 'var(--apb-text, #4a5058)',
                      maxHeight: '150px',
                      overflowY: 'auto',
                      marginTop: '4px',
                      padding: '4px',
                      border: '1px solid var(--apb-border, #e8e9ec)',
                      borderRadius: 'var(--apb-radius-sm)',
                      backgroundColor: 'var(--apb-surface-sunken, #f9fafb)',
                      fontFamily: 'monospace',
                      fontSize: '12px'
                    }}
                  >
                    {dataInfo.columns.map((col: any, index: number) => (
                      <div key={index} style={{ marginBottom: '2px' }}>
                        <span>{col.name}</span>
                        <span style={{ color: 'var(--apb-muted, #656c7a)', marginLeft: '8px' }}>[{col.type}]</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          <h4 style={{ marginTop: '16px', marginBottom: '8px', fontSize: '14px' }}>{t('editor.sampleQueries', { defaultValue: 'Sample queries' })}</h4>
          <ul style={{ margin: 0, paddingLeft: '16px' }}>
            <li style={{ marginBottom: '4px' }}>
              <code
                style={{
                  color: 'var(--apb-text, #4a5058)',
                  backgroundColor: 'var(--apb-surface-sunken, #f9fafb)',
                  padding: '2px 4px',
                  borderRadius: 'var(--apb-radius-sm)'
                }}
              >
                SELECT * FROM table_name LIMIT 100
              </code>
            </li>
            <li style={{ marginBottom: '4px' }}>
              <code
                style={{
                  color: 'var(--apb-text, #4a5058)',
                  backgroundColor: 'var(--apb-surface-sunken, #f9fafb)',
                  padding: '2px 4px',
                  borderRadius: 'var(--apb-radius-sm)'
                }}
              >
                SELECT column1, column2 FROM table_name WHERE column3 {'>'} 100
              </code>
            </li>
            <li>
              <code
                style={{
                  color: 'var(--apb-text, #4a5058)',
                  backgroundColor: 'var(--apb-surface-sunken, #f9fafb)',
                  padding: '2px 4px',
                  borderRadius: 'var(--apb-radius-sm)'
                }}
              >
                SELECT column1, COUNT(*) FROM table_name GROUP BY column1
              </code>
            </li>
          </ul>
        </div>
      )}
    </div>
  );
};
