import React, { useState, useMemo } from 'react';
import { Search, ChevronDown, ChevronUp, Check, X, Edit } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import './datasetDialog.css';

const ColumnManager = ({ columns, onChange }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [editingColumn, setEditingColumn] = useState(null);
  const [sortOrder, setSortOrder] = useState({ field: 'name', direction: 'asc' });
  const { translate } = useDynamicTranslation('componentDataset');

  // Filter columns based on search term
  const filteredColumns = useMemo(() => {
    if (!searchTerm) return columns;
    return columns.filter(column => 
      column.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (column.displayName && column.displayName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (column.dataType && column.dataType.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  }, [columns, searchTerm]);
  
  // Sort columns
  const sortedColumns = useMemo(() => {
    return [...filteredColumns].sort((a, b) => {
      const fieldA = sortOrder.field === 'displayName' && a.displayName 
        ? a.displayName 
        : a[sortOrder.field];
      const fieldB = sortOrder.field === 'displayName' && b.displayName 
        ? b.displayName 
        : b[sortOrder.field];
      
      // String comparison with null handling
      const valueA = fieldA || '';
      const valueB = fieldB || '';
      
      return sortOrder.direction === 'asc' 
        ? valueA.localeCompare(valueB)
        : valueB.localeCompare(valueA);
    });
  }, [filteredColumns, sortOrder]);
  
  // Handle column sorting
  const handleSort = (field) => {
    setSortOrder(prev => ({
      field,
      direction: prev.field === field && prev.direction === 'asc' ? 'desc' : 'asc'
    }));
  };
  
  // Toggle column active status - FIX HERE
  const toggleColumnActive = (columnName, active) => {
    const updatedColumns = columns.map(col => {
      // Match by name instead of index to ensure correct column is toggled
      if (col.name === columnName) {
        return { ...col, active };
      }
      return col;
    });
    onChange(updatedColumns);
  };

  // Handle bulk actions
  const handleBulkAction = (action) => {
    const updatedColumns = columns.map(col => ({
      ...col,
      active: action === 'activate' ? true : false
    }));
    onChange(updatedColumns);
  };
  
  // Handle editing column display name
  const handleEditColumn = (columnName) => {
    const column = columns.find(c => c.name === columnName);
    if (column) {
      setEditingColumn({
        ...column,
        originalName: column.name // Store original name to find column when saving
      });
    }
  };
  
  // Save column edits
  const saveColumnEdit = () => {
    if (!editingColumn) return;
    
    const updatedColumns = columns.map(col => {
      if (col.name === editingColumn.originalName) {
        return {
          ...col,
          displayName: editingColumn.displayName
        };
      }
      return col;
    });
    
    onChange(updatedColumns);
    setEditingColumn(null);
  };
  
  // Cancel column edit
  const cancelColumnEdit = () => {
    setEditingColumn(null);
  };

  const sortHeader = (field, label) => (
    <th
      scope="col"
      className="dataset-wizard-sortable"
      onClick={() => handleSort(field)}
      aria-sort={sortOrder.field === field ? (sortOrder.direction === 'asc' ? 'ascending' : 'descending') : undefined}
    >
      <span className="dataset-wizard-th">
        {label}
        {sortOrder.field === field && (
          sortOrder.direction === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />
        )}
      </span>
    </th>
  );

  return (
    <div className="cx-dlg-section">
      <div className="dataset-wizard-toolbar">
        <div className="dataset-wizard-search">
          <Search size={14} aria-hidden="true" />
          <input
            type="text"
            placeholder={translate('componentProps.dataset.column.search', 'Search columns...')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="cx-dlg-input"
          />
        </div>
        <button
          type="button"
          onClick={() => handleBulkAction('activate')}
          className="cx-btn"
        >
          {translate('componentProps.dataset.column.activateAll', 'Activate All')}
        </button>
        <button
          type="button"
          onClick={() => handleBulkAction('deactivate')}
          className="cx-btn"
        >
          {translate('componentProps.dataset.column.deactivateAll', 'Deactivate All')}
        </button>
      </div>

      <div className="dataset-wizard-tablewrap">
        <table className="cx-dlg-table">
          <thead>
            <tr>
              {sortHeader('active', translate('componentProps.dataset.column.sort.active', 'Active'))}
              {sortHeader('name', translate('componentProps.dataset.column.sort.name', 'Name'))}
              {sortHeader('displayName', translate('componentProps.dataset.column.sort.displayName', 'Display Name'))}
              {sortHeader('dataType', translate('componentProps.dataset.column.sort.dataType', 'Data Type'))}
              <th scope="col" style={{ width: 80 }}>
                <span className="sr-only">{translate('componentProps.dataset.column.actions', 'Actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {sortedColumns.map((column) => (
              <tr key={column.name} className={!column.active ? 'dataset-wizard-row--off' : undefined}>
                <td style={{ width: 70 }}>
                  <input
                    type="checkbox"
                    checked={column.active}
                    onChange={(e) => toggleColumnActive(column.name, e.target.checked)}
                    className="cx-dlg-checkbox"
                    aria-label={column.name}
                    style={{ width: 14, height: 14, accentColor: 'var(--cs-accent)' }}
                  />
                </td>
                <td className={column.active ? 'cx-dlg-strong' : undefined}>{column.name}</td>
                <td>
                  {editingColumn && editingColumn.originalName === column.name ? (
                    <div className="cx-dlg-field__row">
                      <input
                        type="text"
                        value={editingColumn.displayName}
                        onChange={(e) => setEditingColumn({...editingColumn, displayName: e.target.value})}
                        className="cx-dlg-input cx-dlg-input--sm"
                      />
                      <button
                        type="button"
                        onClick={saveColumnEdit}
                        className="cx-btn cx-btn--icon"
                        aria-label={translate('savebutton', 'Save')}
                      >
                        <Check size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={cancelColumnEdit}
                        className="cx-btn cx-btn--icon cx-btn--danger"
                        aria-label={translate('cancelbutton', 'Cancel')}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ) : (
                    column.displayName || column.name
                  )}
                </td>
                <td>
                  <span className="cx-chip">{column.dataType}</span>
                </td>
                <td style={{ textAlign: 'right' }}>
                  {editingColumn && editingColumn.originalName === column.name ? (
                    null
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleEditColumn(column.name)}
                      className="cx-btn cx-btn--icon"
                      aria-label={translate('editbutton', 'Edit')}
                    >
                      <Edit size={14} />
                    </button>
                  )}
                </td>
              </tr>
            ))}

            {sortedColumns.length === 0 && (
              <tr>
                <td colSpan={5} className="cx-dlg-muted" style={{ textAlign: 'center', padding: '16px 10px' }}>
                  {translate('componentProps.dataset.column.noMatch', 'No columns found matching your search.')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="cx-dlg-field__help">
        {translate('componentProps.dataset.column.count', '{filtered} of {total} columns shown')
          .replace('{filtered}', filteredColumns.length)
          .replace('{total}', columns.length)}
      </div>
    </div>
  );
};

export default ColumnManager;
