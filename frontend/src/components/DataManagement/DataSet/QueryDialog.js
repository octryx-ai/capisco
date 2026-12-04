import React, { useState, useEffect } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { toast } from 'react-toastify';
import { Play, Download, ChevronLeft, ChevronRight } from 'lucide-react';
import axios from 'axios';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { CxDialog } from '../../ui/CxDialog';
import { Notice } from '../../ui/SettingsSection';
import './datasetDialog.css';

const QueryDialog = ({ isOpen, onClose, dataset }) => {
  const { getBackendUrl, getApiHeaders } = useAuth();
  const { translate } = useDynamicTranslation();
  const [query, setQuery] = useState('');
  const [queryResult, setQueryResult] = useState(null);
  const [activeColumns, setActiveColumns] = useState([]);
  const [isExecuting, setIsExecuting] = useState(false);
  const [isLoadingColumns, setIsLoadingColumns] = useState(false);
  const [currentPage, setCurrentPage] = useState(0);
  const [pageSize, setPageSize] = useState(50);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isOpen && dataset) {
      fetchActiveColumns();
      // Set a default query
      setQuery(`SELECT * FROM ${dataset.tableName || 'dataset_table'} LIMIT 10;`);
    }
  }, [isOpen, dataset]);

  const fetchActiveColumns = async () => {
    if (!dataset) return;
    
    setIsLoadingColumns(true);
    try {
      const response = await axios.get(
        `${getBackendUrl()}/api/datasets/${dataset.id}/columns/active`,
        { headers: getApiHeaders() }
      );
      setActiveColumns(response.data);
    } catch (err) {
      console.error("Error fetching active columns:", err);
      toast.error(translate('query.error.columns', 'Failed to load columns'));
    } finally {
      setIsLoadingColumns(false);
    }
  };

  const executeQuery = async () => {
    if (!query.trim()) {
      toast.error(translate('query.error.empty', 'Please enter a query'));
      return;
    }

    setIsExecuting(true);
    setError(null);
    try {
      const response = await axios.post(
        `${getBackendUrl()}/api/datasets/${dataset.id}/query`,
        {
          query: query.trim(),
          offset: currentPage * pageSize,
          limit: pageSize
        },
        { headers: getApiHeaders() }
      );
      setQueryResult(response.data);
      toast.success(translate('query.success', 'Query executed successfully'));
    } catch (err) {
      console.error("Error executing query:", err);
      const errorMessage = typeof err?.response?.data === 'string'
        ? err.response.data
        : err?.response?.data?.message
        || err?.response?.data?.detail
        || err?.message
        || 'Query execution failed';
      setError(errorMessage);
      toast.error(translate('query.error.execution', 'Query execution failed: {error}')
        .replace('{error}', errorMessage));
    } finally {
      setIsExecuting(false);
    }
  };

  const handlePageChange = (newPage) => {
    setCurrentPage(newPage);
    // Re-execute query with new offset
    if (queryResult && query.trim()) {
      executeQuery();
    }
  };

  const exportResults = () => {
    if (!queryResult || !queryResult.rows.length) {
      toast.error(translate('query.error.nodata', 'No data to export'));
      return;
    }

    // Create CSV content
    const headers = queryResult.columns.join(',');
    const csvContent = [
      headers,
      ...queryResult.rows.map(row => 
        queryResult.columns.map(col => row[col] || '').join(',')
      )
    ].join('\n');

    // Download CSV
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `query_results_${dataset.name}_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
    
    toast.success(translate('query.export.success', 'Results exported successfully'));
  };

  if (!isOpen) return null;

  const pagination = queryResult && queryResult.totalRows > pageSize && (
    <>
      <label htmlFor="querydialog-pagesize">
        {translate('query.pagination.pagesize', 'Page size')}:
      </label>
      <select
        id="querydialog-pagesize"
        value={pageSize}
        onChange={(e) => {
          setPageSize(Number(e.target.value));
          setCurrentPage(0);
        }}
        className="cx-dlg-input cx-dlg-input--sm"
        style={{ width: 70 }}
      >
        <option value={25}>25</option>
        <option value={50}>50</option>
        <option value={100}>100</option>
      </select>
      <button
        type="button"
        onClick={() => handlePageChange(currentPage - 1)}
        disabled={currentPage === 0}
        className="cx-btn cx-btn--icon"
        aria-label={translate('queryResults.prevPage', 'Previous page')}
      >
        <ChevronLeft size={14} />
      </button>
      <span>
        {translate('query.pagination.page', 'Page {current} of {total}')
          .replace('{current}', currentPage + 1)
          .replace('{total}', Math.ceil(queryResult.totalRows / pageSize))}
      </span>
      <button
        type="button"
        onClick={() => handlePageChange(currentPage + 1)}
        disabled={(currentPage + 1) * pageSize >= queryResult.totalRows}
        className="cx-btn cx-btn--icon"
        aria-label={translate('queryResults.nextPage', 'Next page')}
      >
        <ChevronRight size={14} />
      </button>
    </>
  );

  return (
    <CxDialog
      onClose={onClose}
      size="xl"
      titleId="querydialog-dialog-title"
      title={`${translate('query.title', 'Query Dataset')}: ${dataset?.name ?? ''}`}
      subtitle={translate('query.subtitle', 'Execute SQL queries on your dataset')}
      closeLabel={translate('close', 'Close')}
      bodyClassName="cx-dlg__body--flush"
      footerStart={pagination || undefined}
      footer={(
        <button type="button" onClick={onClose} className="cx-btn">
          {translate('close', 'Close')}
        </button>
      )}
    >
      <div className="dataset-wizard-query">
        {/* Left Panel - Columns */}
        <aside className="dataset-wizard-query__cols">
          <h3 className="cx-dlg-section__title">
            {translate('query.columns.title', 'Active Columns')}
          </h3>
          {isLoadingColumns ? (
            <div className="cx-dlg-field__help">
              {translate('loading', 'Loading...')}
            </div>
          ) : (
            <div className="dataset-wizard-query__collist">
              {activeColumns.map((column, index) => (
                <button
                  type="button"
                  key={index}
                  className="dataset-wizard-query__col"
                  title={translate('query.hint', 'Only SELECT statements are allowed. Click on columns to add them to your query.')}
                  onClick={() => {
                    const columnName = column.columnName || column.name;
                    setQuery(prev => prev + (prev.endsWith(' ') ? '' : ' ') + columnName);
                  }}
                >
                  <span className="dataset-wizard-query__colname">{column.columnName || column.name}</span>
                  <span className="dataset-wizard-query__coltype">{column.dataType || column.type}</span>
                </button>
              ))}
              {activeColumns.length === 0 && (
                <div className="cx-dlg-field__help">
                  {translate('query.columns.empty', 'No active columns found')}
                </div>
              )}
            </div>
          )}
        </aside>

        {/* Right Panel - Query and Results */}
        <div className="dataset-wizard-query__main">
          {/* Query Editor */}
          <div className="dataset-wizard-query__editor">
            <div className="cx-dlg-section__head" style={{ alignItems: 'center' }}>
              <label htmlFor="querydialog-sql" className="cx-dlg-field__label">
                {translate('query.editor.title', 'SQL Query')}
              </label>
              <div className="cx-dlg-actions">
                {queryResult && (
                  <button
                    type="button"
                    onClick={exportResults}
                    className="cx-btn"
                  >
                    <Download size={13} aria-hidden="true" />
                    {translate('query.export', 'Export')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={executeQuery}
                  disabled={isExecuting || !query.trim()}
                  className="cx-btn cx-btn--primary"
                >
                  <Play size={13} aria-hidden="true" />
                  {isExecuting ? translate('query.executing', 'Executing...') : translate('query.execute', 'Execute')}
                </button>
              </div>
            </div>
            <textarea
              id="querydialog-sql"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={translate('query.placeholder', 'Enter your SQL query here...')}
              className="cx-dlg-input cx-dlg-input--mono"
              rows={6}
            />
            <span className="cx-dlg-field__help">
              {translate('query.hint', 'Only SELECT statements are allowed. Click on columns to add them to your query.')}
            </span>

            {/* Error Display */}
            {error && (
              <Notice tone="danger" title={translate('query.error.title', 'Query Error')} role="alert">
                {error}
              </Notice>
            )}
          </div>

          {/* Results */}
          <div className="dataset-wizard-query__results">
            {queryResult ? (
              <>
                <div className="cx-dlg-section__head">
                  <h3 className="cx-dlg-section__title">
                    {translate('query.results.title', 'Query Results')}
                    {' '}({queryResult.totalRows} {translate('query.results.rows', 'rows')})
                  </h3>
                  <span className="cx-dlg-field__help">
                    {translate('query.results.showing', 'Showing {start}-{end} of {total}')
                      .replace('{start}', currentPage * pageSize + 1)
                      .replace('{end}', Math.min((currentPage + 1) * pageSize, queryResult.totalRows))
                      .replace('{total}', queryResult.totalRows)}
                  </span>
                </div>

                <div className="dataset-wizard-tablewrap dataset-wizard-query__table">
                  <table className="cx-dlg-table">
                    <thead>
                      <tr>
                        {queryResult.columns.map((column, index) => (
                          <th key={index} scope="col">{column}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {queryResult.rows.map((row, rowIndex) => (
                        <tr key={rowIndex}>
                          {queryResult.columns.map((column, cellIndex) => (
                            <td
                              key={cellIndex}
                              className="dataset-wizard-query__cell"
                              title={row[column]}
                            >
                              {row[column]}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className="dataset-wizard-query__empty">
                <p className="cx-empty__title">{translate('query.results.title', 'Query Results')}</p>
                <p className="cx-empty__text">{translate('query.results.empty', 'Execute a query to see results here')}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </CxDialog>
  );
};

export default QueryDialog;
