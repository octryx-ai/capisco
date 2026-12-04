import React, { useState, useMemo } from 'react';
import { Search, Database, Loader2, ChevronDown, ChevronRight, Table as TableIcon } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import './datasetDialog.css';

const TableSelector = ({ tables, isLoading, selectedTable, onSelect }) => {
  const { translate } = useDynamicTranslation('componentDataset');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedSchemas, setExpandedSchemas] = useState({});
  
  // Group tables by schema
  const tablesBySchema = useMemo(() => {
    const grouped = {};
    
    tables.forEach(table => {
      const schema = table.schema || translate('componentProps.dataset.table.schema.default', 'Default Schema');
      if (!grouped[schema]) {
        grouped[schema] = [];
      }
      grouped[schema].push(table);
    });
    
    return grouped;
  }, [tables, translate]);
  
  // Filter tables based on search term
  const filteredSchemas = useMemo(() => {
    if (!searchTerm.trim()) return tablesBySchema;
    
    const filtered = {};
    
    Object.keys(tablesBySchema).forEach(schema => {
      const matchingTables = tablesBySchema[schema].filter(
        table => table.name.toLowerCase().includes(searchTerm.toLowerCase())
      );
      
      if (matchingTables.length > 0) {
        filtered[schema] = matchingTables;
      }
    });
    
    return filtered;
  }, [tablesBySchema, searchTerm]);
  
  // Toggle schema expansion
  const toggleSchema = (schema) => {
    setExpandedSchemas(prev => ({
      ...prev,
      [schema]: !prev[schema]
    }));
  };
  
  // Expand all schemas by default when there are few tables
  const shouldExpandAll = tables.length <= 10;
  
  // Ensure schema is expanded when it's selected
  React.useEffect(() => {
    if (selectedTable) {
      const selectedSchemaName = tables.find(t => t.name === selectedTable)?.schema || 
        translate('componentProps.dataset.table.schema.default', 'Default Schema');
      
      setExpandedSchemas(prev => ({
        ...prev,
        [selectedSchemaName]: true
      }));
    }
  }, [selectedTable, tables, translate]);
  
  return (
    <div className="cx-dlg-section">
      {/* Search box */}
      <div className="dataset-wizard-search">
        <Search size={14} aria-hidden="true" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="cx-dlg-input"
          placeholder={translate('componentProps.dataset.table.search', 'Search tables...')}
        />
      </div>

      {/* Table list */}
      <div className="dataset-wizard-list dataset-wizard-list--tall">
        {isLoading ? (
          <div className="dataset-wizard-list__state">
            <Loader2 size={16} className="cx-dlg-spin" aria-hidden="true" />
            <span>{translate('componentProps.dataset.table.loading', 'Loading tables...')}</span>
          </div>
        ) : Object.keys(filteredSchemas).length === 0 ? (
          <div className="dataset-wizard-list__state">
            <strong>
              {searchTerm
                ? translate('componentProps.dataset.table.noMatch', 'No tables match your search')
                : translate('componentProps.dataset.table.empty', 'No tables found')}
            </strong>
            <span>{translate('componentProps.dataset.table.checkConnection', 'Check your database connection or credentials')}</span>
          </div>
        ) : (
          <div role="listbox" aria-label={translate('componentProps.dataset.table.search', 'Search tables...')}>
            {Object.keys(filteredSchemas).map((schema) => {
              const isExpanded = expandedSchemas[schema] || shouldExpandAll;
              const tableCount = filteredSchemas[schema].length;

              return (
                <div key={schema} role="group" aria-label={schema}>
                  <button
                    type="button"
                    className="dataset-wizard-list__group"
                    aria-expanded={isExpanded}
                    onClick={() => toggleSchema(schema)}
                  >
                    {isExpanded ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
                    <Database size={13} aria-hidden="true" />
                    <span>{schema}</span>
                    <span className="cx-dlg-muted" style={{ fontWeight: 400 }}>
                      {translate('componentProps.dataset.table.schema.tables', '{count} tables')
                        .replace('{count}', tableCount)}
                    </span>
                  </button>

                  {isExpanded && filteredSchemas[schema].map((table) => (
                    <button
                      type="button"
                      role="option"
                      key={`${table.schema}-${table.name}`}
                      aria-selected={selectedTable === table.name}
                      className="dataset-wizard-list__item"
                      onClick={() => onSelect(table)}
                    >
                      <TableIcon size={13} aria-hidden="true" />
                      <span>{table.name}</span>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default TableSelector;
