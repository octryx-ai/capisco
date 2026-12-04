import { SavedFilterSetsTable } from './SavedFilterSetsTable';
import React, { useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Save, BookmarkPlus, Download, Upload, AlertCircle } from 'lucide-react';
import { SavedFilterSet } from '../shared/types';

interface SavedFiltersManagerProps {
  savedFilterSets: SavedFilterSet[];
  activeFilters: any[]; // Active filters for potential addition
  columns: string[]; // Available columns
  columnDataTypes: Record<string, string>; // Column data types
  onClose: () => void;
  onUpdate: (updatedFilterSets: SavedFilterSet[]) => void;
  onEditFilters: (filterSet: SavedFilterSet) => void; // New callback for filter editing
}

// Create an interface extending SavedFilterSet for editing state
interface EditingSavedFilterSet extends SavedFilterSet {
  bgColor: string;
  textColor: string;
  borderColor: string;
}

export const SavedFiltersManager: React.FC<SavedFiltersManagerProps> = ({
  savedFilterSets,
  activeFilters,
  columns,
  columnDataTypes,
  onClose,
  onUpdate,
  onEditFilters
}) => {
  const { t } = useTranslation();
  const [filterSets, setFilterSets] = useState<SavedFilterSet[]>(savedFilterSets);
  const [editingFilter, setEditingFilter] = useState<EditingSavedFilterSet | null>(null);
  // Add state for import error messages
  const [importError, setImportError] = useState<string | null>(null);
  
  // Add file input ref
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Color options for filter sets
  const colorOptions = [
    { bg: '#eef3fb', text: '#2f5ba8', border: '#bae6fd' }, // Blue (default)
    { bg: '#f1f7f3', text: '#059669', border: '#a7f3d0' }, // Green
    { bg: '#fff7ed', text: '#ea580c', border: '#fed7aa' }, // Orange
    { bg: '#fdf3f3', text: '#c02f2f', border: '#fecaca' }, // Red
    { bg: '#f5f3ff', text: '#70478c', border: '#ddd6fe' }, // Purple
    { bg: '#f1f7f3', text: '#1c7a52', border: '#bbf7d0' }, // Dark Green
    { bg: '#fdf2f8', text: '#db2777', border: '#fbcfe8' }, // Pink
  ];

  // Set editing filter with default colors if needed
  const startEditing = (filterSet: SavedFilterSet) => {
    setEditingFilter({
      ...filterSet
    });
  };

  // Update a filter set
  const updateFilterSet = (id: string, updates: Partial<SavedFilterSet>) => {
    const updatedFilterSets = filterSets.map(fs => 
      fs.id === id ? { ...fs, ...updates, updatedAt: new Date().toISOString() } : fs
    );
    setFilterSets(updatedFilterSets);
  };

  // Delete a filter set
  const deleteFilterSet = (id: string) => {
    const updatedFilterSets = filterSets.filter(fs => fs.id !== id);
    setFilterSets(updatedFilterSets);
  };

  // Save changes
  const saveChanges = () => {
    onUpdate(filterSets);
    onClose();
  };

  // Export filter sets to JSON file
  const exportFilterSets = () => {
    // Create a JSON blob from the filter sets
    const dataStr = JSON.stringify(filterSets, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    
    // Create download link and trigger download
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `filter-sets-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    
    // Clean up
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };
  
  // Trigger file input click for import
  const triggerImportDialog = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };
  
  // Handle file import
  const handleImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const importedSets: SavedFilterSet[] = JSON.parse(content);
        
        // Validate imported data
        if (!Array.isArray(importedSets)) {
          throw new Error(t('table.importNotAnArray', { defaultValue: 'The imported data is not an array' }));
        }
        
        // Check that required fields exist in each filter set
        const validImportedSets = importedSets.filter(set => {
          return (
            typeof set.id === 'string' && 
            typeof set.name === 'string' && 
            Array.isArray(set.filters) &&
            typeof set.bgColor === 'string' &&
            typeof set.textColor === 'string' &&
            typeof set.borderColor === 'string'
          );
        });
        
        if (validImportedSets.length === 0) {
          throw new Error(t('table.noValidFilterSets', { defaultValue: 'No valid filter sets found' }));
        }
        
        if (validImportedSets.length < importedSets.length) {
          setImportError(t('table.filterSetsIgnored', {
          defaultValue: 'Warning: {{n}} invalid filter sets were ignored',
          n: importedSets.length - validImportedSets.length
        }));
        } else {
          setImportError(null);
        }
        
        // Add imported filter sets to existing ones
        // Generate new IDs to avoid conflicts
        const newSets = validImportedSets.map(set => ({
          ...set,
          id: `filter-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          importedAt: new Date().toISOString()
        }));
        
        setFilterSets([...filterSets, ...newSets]);
      } catch (error) {
        console.error("Error importing filter sets:", error);
        setImportError(t('table.filterImportFailed', {
        defaultValue: 'Import failed: {{detail}}',
        detail: error instanceof Error
          ? error.message
          : t('table.unknownError', { defaultValue: 'Unknown error' })
      }));
      }
      
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    };
    
    reader.readAsText(file);
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 1000
    }}>
      <div style={{
        backgroundColor: 'var(--apb-surface)',
        borderRadius: 'var(--apb-radius)',
        width: '100%',
        maxWidth: '700px',
        maxHeight: '80vh',
        padding: '20px',
        boxShadow: 'var(--apb-shadow-float)',
        display: 'flex',
        flexDirection: 'column'
      }}>
        {/* Header with title and close button */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '16px'
        }}>
          <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 600, display: 'flex', alignItems: 'center' }}>
            <BookmarkPlus size={20} style={{ marginRight: '8px' }} />
            {t('filterSets.manageTitle', { defaultValue: 'Manage saved filters' })}
          </h3>
          <div>
            {/* Add export/import buttons */}
            <button
              onClick={exportFilterSets}
              style={{
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                color: 'var(--cs-accent)',
                marginRight: '12px',
                display: 'inline-flex',
                alignItems: 'center'
              }}
              title={t('table.exportFilterSets', { defaultValue: 'Export filter sets' })}
            >
              <Download size={18} style={{ marginRight: '4px' }} />
              {t('filterSets.export', { defaultValue: 'Export' })}
            </button>
            <button
              onClick={triggerImportDialog}
              style={{
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                color: 'var(--cs-accent)',
                marginRight: '12px',
                display: 'inline-flex',
                alignItems: 'center'
              }}
              title={t('table.importFilterSets', { defaultValue: 'Import filter sets' })}
            >
              <Upload size={18} style={{ marginRight: '4px' }} />
              {t('filterSets.import', { defaultValue: 'Import' })}
            </button>
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={handleImport} 
              accept=".json" 
              style={{ display: 'none' }} 
            />
            <button
              onClick={onClose}
              style={{
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                color: 'var(--apb-muted)'
              }}
            >
              <X size={20} />
            </button>
          </div>
        </div>
        
        {/* Import error message */}
        {importError && (
          <div style={{
            backgroundColor: 'color-mix(in srgb, var(--cs-danger) 10%, var(--apb-surface))',
            color: 'var(--cs-danger)',
            padding: '8px 12px',
            borderRadius: 'var(--apb-radius-sm)',
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center'
          }}>
            <AlertCircle size={16} style={{ marginRight: '8px' }} />
            {importError}
          </div>
        )}

        {/* Filter sets table */}
        <SavedFilterSetsTable
          filterSets={filterSets}
          t={t}
          editingFilter={editingFilter}
          setEditingFilter={setEditingFilter}
          onEditFilters={onEditFilters}
          colorOptions={colorOptions}
          updateFilterSet={updateFilterSet}
          startEditing={startEditing}
          deleteFilterSet={deleteFilterSet}
        />

        {/* Footer with buttons */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button
            onClick={onClose}
            style={{
              padding: '8px 16px',
              backgroundColor: 'var(--apb-surface-alt)',
              color: 'var(--apb-text)',
              border: '1px solid var(--apb-border)',
              borderRadius: 'var(--apb-radius-sm)',
              cursor: 'pointer',
              fontSize: '14px'
            }}
          >
            {t('widget.cancel', { defaultValue: "Cancel" })}
          </button>
          <button
            onClick={saveChanges}
            style={{
              padding: '8px 16px',
              backgroundColor: 'var(--cs-accent)',
              color: 'var(--cs-on-accent, #fff)',
              border: 'none',
              borderRadius: 'var(--apb-radius-sm)',
              cursor: 'pointer',
              fontSize: '14px',
              display: 'flex',
              alignItems: 'center'
            }}
          >
            <Save size={16} style={{ marginRight: '8px' }} />
            {t('widget.saveChanges', { defaultValue: "Save the changes" })}
          </button>
        </div>
      </div>
    </div>
  );
};

export type { EditingSavedFilterSet };
