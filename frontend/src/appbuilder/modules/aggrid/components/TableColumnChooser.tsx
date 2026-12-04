import type { TFunction } from 'i18next';
import React from 'react';
import { AgGridReact } from 'ag-grid-react';
import { ColDef } from 'ag-grid-community';
import { FilterTab } from '../../../types/UserSettings';
import { matchingChooserColumns } from '../shared/columnAudience';
import { ChevronUp, ChevronDown, Search, CheckSquare, Square } from 'lucide-react';

interface TableColumnChooserProps {
  showColumnSettingsDialog: boolean;
  setShowColumnSettingsDialog: React.Dispatch<React.SetStateAction<boolean>>;
  setColumnSearchTerm: React.Dispatch<React.SetStateAction<string>>;
  t: TFunction<'translation', undefined>;
  columnDefs: ColDef<any, any>[];
  chooserIds: string[];
  activeTabId: string;
  handleTabChange: (tabId: string) => void;
  systemFilterTabs: FilterTab[];
  columnViewName: string;
  setColumnViewName: React.Dispatch<React.SetStateAction<string>>;
  columnSearchTerm: string;
  columnFilterMode: 'all' | 'visible' | 'hidden';
  setColumnFilterMode: React.Dispatch<React.SetStateAction<'all' | 'visible' | 'hidden'>>;
  gridRef: React.MutableRefObject<AgGridReact<any>>;
  dialogOrder: string[];
  dialogVisibility: Record<string, boolean>;
  commitDialogState: (order: string[], visibility: Record<string, boolean>) => void;
  handleSaveDialogSettings: () => Promise<void>;
}

export function TableColumnChooser({
  showColumnSettingsDialog,
  setShowColumnSettingsDialog,
  setColumnSearchTerm,
  t,
  columnDefs,
  chooserIds,
  activeTabId,
  handleTabChange,
  systemFilterTabs,
  columnViewName,
  setColumnViewName,
  columnSearchTerm,
  columnFilterMode,
  setColumnFilterMode,
  gridRef,
  dialogOrder,
  dialogVisibility,
  commitDialogState,
  handleSaveDialogSettings
}: TableColumnChooserProps) {
  return (
    <>
      {/* Column Settings Dialog */}
      {showColumnSettingsDialog && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000
          }}
          onClick={() => {
            setShowColumnSettingsDialog(false);
            setColumnSearchTerm(''); // Reset search when closing
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('table.columnSettings', { defaultValue: 'Column settings' })}
            style={{
              color: 'var(--apb-text)',
              background: 'var(--apb-surface)',
              borderRadius: 'var(--apb-radius)',
              padding: 24,
              minWidth: 400,
              maxWidth: 600,
              maxHeight: '80vh',
              overflow: 'auto',
              border: '1px solid var(--apb-border)',
              boxShadow: 'var(--apb-shadow-float)'
            }}
            onClick={e => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 16px 0', fontSize: '18px', fontWeight: 600, color: 'var(--apb-heading)' }}>
              {t('table.columnSettings', { defaultValue: 'Column settings' })}
            </h3>

            <div style={{ marginBottom: 16 }}>
              <p style={{ fontSize: '14px', color: 'var(--apb-muted)', margin: '0 0 12px 0' }}>
                {t('table.columnChooserHint', {
                  defaultValue: 'Choose which columns are shown and change their order. {{n}} columns available.',
                  n: (() => {
                    return chooserIds.length;
                  })()
                })}
              </p>
            </div>

            <div style={{ display: 'grid', gap: 8, marginBottom: 16 }}>
              <label style={{ display: 'grid', gap: 4, fontSize: 14 }}>
                {t('table.savedView', { defaultValue: 'View' })}
                <select
                  value={activeTabId}
                  onChange={event => {
                    handleTabChange(event.target.value);
                    setShowColumnSettingsDialog(false);
                  }}
                  style={{ padding: 8, border: '1px solid var(--apb-border)', borderRadius: 'var(--apb-radius-sm)' }}
                >
                  {systemFilterTabs.map(tab => (
                    <option key={tab.id} value={tab.id}>
                      {tab.name}
                    </option>
                  ))}
                </select>
              </label>
              <label style={{ display: 'grid', gap: 4, fontSize: 14 }}>
                {t('table.privateViewName', { defaultValue: 'Save as a new private view (optional)' })}
                <input
                  value={columnViewName}
                  maxLength={80}
                  onChange={event => setColumnViewName(event.target.value)}
                  style={{ padding: 8, border: '1px solid var(--apb-border)', borderRadius: 'var(--apb-radius-sm)' }}
                />
              </label>
            </div>
            {/* Search and bulk actions */}
            <div style={{ marginBottom: 16 }}>
              {/* Search input + visibility filter */}
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}>
                <div style={{ position: 'relative', flex: 1 }}>
                  <Search size={16} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--apb-muted)' }} />
                  <input
                    type="text"
                    placeholder={t('table.searchColumns', { defaultValue: 'Search the columns...' })}
                    value={columnSearchTerm}
                    onChange={e => setColumnSearchTerm(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 8px 8px 32px',
                      border: '1px solid var(--apb-border)',
                      borderRadius: 'var(--apb-radius)',
                      fontSize: '14px',
                      outline: 'none'
                    }}
                  />
                </div>
                <select
                  value={columnFilterMode}
                  onChange={e => setColumnFilterMode(e.target.value as any)}
                  title={t('table.filterByVisibility', { defaultValue: 'Filter by visibility' })}
                  style={{ padding: '8px', border: '1px solid var(--apb-border)', borderRadius: 'var(--apb-radius)', fontSize: '14px' }}
                >
                  <option value="all">{t('table.allColumns', { defaultValue: 'All' })}</option>
                  <option value="visible">{t('table.onlyActive', { defaultValue: 'Only active' })}</option>
                  <option value="hidden">{t('table.onlyInactive', { defaultValue: 'Only inactive' })}</option>
                </select>
              </div>

              {/* Bulk action buttons */}
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={() => {
                    console.log('🟢 Enable all clicked');
                    const api = gridRef.current?.api;
                    if (!api) {
                      console.warn('⚠️ No API available');
                      return;
                    }

                    const targetColIds = matchingChooserColumns(
                      dialogOrder || [],
                      columnDefs,
                      chooserIds,
                      columnSearchTerm,
                      dialogVisibility,
                      columnFilterMode
                    );

                    console.log('🟢 Enabling columns:', targetColIds);

                    const nextVisibility = { ...dialogVisibility };
                    targetColIds.forEach(id => {
                      nextVisibility[id] = true;
                    });
                    commitDialogState(dialogOrder || [], nextVisibility);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 12px',
                    border: '1px solid var(--cs-ok)',
                    background: 'color-mix(in srgb, var(--cs-ok) 10%, var(--apb-surface))',
                    color: 'color-mix(in srgb, var(--cs-ok) 70%, var(--apb-heading))',
                    borderRadius: 'var(--apb-radius-sm)',
                    fontSize: '12px',
                    cursor: 'pointer'
                  }}
                >
                  <CheckSquare size={14} />
                  {t('table.enableAll', { defaultValue: 'Enable all' })}
                </button>
                <button
                  onClick={() => {
                    console.log('🔴 Disable all clicked');
                    const api = gridRef.current?.api;
                    if (!api) {
                      console.warn('⚠️ No API available');
                      return;
                    }

                    const targetColIds = matchingChooserColumns(
                      dialogOrder || [],
                      columnDefs,
                      chooserIds,
                      columnSearchTerm,
                      dialogVisibility,
                      columnFilterMode
                    );

                    console.log('🔴 Disabling columns:', targetColIds);

                    const nextVisibility = { ...dialogVisibility };
                    targetColIds.forEach(id => {
                      nextVisibility[id] = false;
                    });
                    commitDialogState(dialogOrder || [], nextVisibility);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 12px',
                    border: '1px solid var(--cs-danger)',
                    background: 'color-mix(in srgb, var(--cs-danger) 10%, var(--apb-surface))',
                    color: 'var(--cs-danger)',
                    borderRadius: 'var(--apb-radius-sm)',
                    fontSize: '12px',
                    cursor: 'pointer'
                  }}
                >
                  <Square size={14} />
                  {t('table.disableAll', { defaultValue: 'Disable all' })}
                </button>
              </div>
            </div>

            {/* Column list with drag and drop */}
            <div style={{ marginBottom: 20 }}>
              <h4 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--apb-text)', margin: '0 0 8px 0' }}>
                {t('table.columnConfiguration', { defaultValue: 'Column configuration' })}
              </h4>
              <div style={{ maxHeight: 400, overflow: 'auto', border: '1px solid var(--apb-border)', borderRadius: 'var(--apb-radius-sm)', padding: 8 }}>
                {(() => {
                  // Source order for dialog: from dialogOrder (initialized from columnOrder), fallback to defs
                  let order = dialogOrder;
                  if (!order || order.length === 0) {
                    const defs: any[] = Array.isArray(columnDefs) ? (columnDefs as any[]) : [];
                    order = defs.map((d: any) => d.field || d.colId).filter(Boolean);
                  }
                  const visMap = dialogVisibility;

                  // Build filtered list of column IDs
                  const filteredIds = matchingChooserColumns(order || [], columnDefs, chooserIds, columnSearchTerm, visMap, columnFilterMode);

                  if (filteredIds.length === 0) {
                    return (
                      <p style={{ color: 'var(--apb-muted)', fontSize: '14px', textAlign: 'center', padding: 20 }}>
                        {columnSearchTerm
                          ? t('table.noColumnsFound', { defaultValue: 'No columns found for "{{term}}"', term: columnSearchTerm })
                          : t('table.noColumnsAvailable', { defaultValue: 'No columns available' })}
                      </p>
                    );
                  }

                  return filteredIds.map((colId: string, index: number) => {
                    const isVisible = visMap[colId] !== undefined ? visMap[colId] : true;
                    return (
                      <div
                        key={colId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '6px 4px',
                          fontSize: '14px',
                          color: 'var(--apb-text)',
                          borderRadius: 'var(--apb-radius-sm)',
                          border: '1px solid transparent',
                          cursor: 'move'
                        }}
                        draggable
                        onDragStart={e => {
                          e.dataTransfer.setData('text/plain', colId);
                          console.log('🎯 Drag started:', colId);
                        }}
                        onDragOver={e => {
                          e.preventDefault();
                          e.currentTarget.style.borderColor = 'var(--cs-accent)';
                          e.currentTarget.style.background = 'var(--cs-accent-soft)';
                        }}
                        onDragLeave={e => {
                          e.currentTarget.style.borderColor = 'transparent';
                          e.currentTarget.style.background = 'transparent';
                        }}
                        onDrop={e => {
                          e.preventDefault();
                          e.currentTarget.style.borderColor = 'transparent';
                          e.currentTarget.style.background = 'transparent';

                          const draggedColId = e.dataTransfer.getData('text/plain');
                          const targetColId = colId;
                          if (draggedColId && draggedColId !== targetColId) {
                            const nextOrder = [...(dialogOrder || [])];
                            const from = nextOrder.indexOf(draggedColId);
                            const to = nextOrder.indexOf(targetColId);
                            if (from !== -1 && to !== -1) {
                              nextOrder.splice(to, 0, ...nextOrder.splice(from, 1));
                              commitDialogState(nextOrder, dialogVisibility);
                            }
                          }
                        }}
                      >
                        <input
                          type="checkbox"
                          aria-label={String(columnDefs.find(def => (def.field || def.colId) === colId)?.headerName || colId)}
                          checked={isVisible}
                          onChange={e => {
                            commitDialogState(dialogOrder || [], { ...dialogVisibility, [colId]: e.target.checked });
                          }}
                        />
                        <span style={{ flex: 1 }} title={t('table.dragToReorder', { defaultValue: 'Drag & drop to reorder' })}>
                          {columnDefs.find(def => (def.field || def.colId) === colId)?.headerName || colId}
                        </span>

                        {/* Up/Down buttons */}
                        <div style={{ display: 'flex', gap: 2 }}>
                          <button
                            onClick={() => {
                              const nextOrder = [...(dialogOrder || [])];
                              const index = nextOrder.indexOf(colId);
                              if (index > 0) {
                                nextOrder.splice(index - 1, 0, ...nextOrder.splice(index, 1));
                                commitDialogState(nextOrder, dialogVisibility);
                              }
                            }}
                            disabled={index === 0}
                            style={{
                              border: 'none',
                              background: index === 0 ? 'var(--apb-surface-sunken)' : 'var(--apb-surface-alt)',
                              color: index === 0 ? 'var(--apb-placeholder)' : 'var(--apb-text)',
                              padding: '2px 4px',
                              borderRadius: 'var(--apb-radius-sm)',
                              cursor: index === 0 ? 'not-allowed' : 'pointer',
                              display: 'flex',
                              alignItems: 'center'
                            }}
                            title={t('widget.moveUp', { defaultValue: 'Move up' })}
                          >
                            <ChevronUp size={12} />
                          </button>
                          <button
                            onClick={() => {
                              const nextOrder = [...(dialogOrder || [])];
                              const index = nextOrder.indexOf(colId);
                              if (index !== -1 && index < nextOrder.length - 1) {
                                nextOrder.splice(index + 1, 0, ...nextOrder.splice(index, 1));
                                commitDialogState(nextOrder, dialogVisibility);
                              }
                            }}
                            disabled={index === filteredIds.length - 1}
                            style={{
                              border: 'none',
                              background: index === filteredIds.length - 1 ? 'var(--apb-surface-sunken)' : 'var(--apb-surface-alt)',
                              color: index === filteredIds.length - 1 ? 'var(--apb-placeholder)' : 'var(--apb-text)',
                              padding: '2px 4px',
                              borderRadius: 'var(--apb-radius-sm)',
                              cursor: index === filteredIds.length - 1 ? 'not-allowed' : 'pointer',
                              display: 'flex',
                              alignItems: 'center'
                            }}
                            title={t('widget.moveDown', { defaultValue: 'Move down' })}
                          >
                            <ChevronDown size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              {/* TABLE preferences are private to this user, including shared-filter views. */}
              <button
                onClick={handleSaveDialogSettings}
                style={{
                  padding: '8px 16px',
                  borderRadius: 'var(--apb-radius)',
                  border: '1px solid var(--cs-ok)',
                  background: 'color-mix(in srgb, var(--cs-ok) 12%, var(--apb-surface))',
                  color: 'color-mix(in srgb, var(--cs-ok) 70%, var(--apb-heading))',
                  cursor: 'pointer'
                }}
                title={t('table.applyAndSave', { defaultValue: 'Apply & save' })}
              >
                {t('table.applyAndSave', { defaultValue: 'Apply & save' })}
              </button>
              <button
                onClick={() => {
                  commitDialogState(dialogOrder || [], dialogVisibility);
                  setShowColumnSettingsDialog(false);
                  setColumnSearchTerm(''); // Reset search when closing
                }}
                style={{
                  padding: '8px 16px',
                  borderRadius: 'var(--apb-radius)',
                  border: '1px solid var(--apb-border)',
                  background: 'var(--apb-surface-sunken)',
                  color: 'var(--apb-text)',
                  cursor: 'pointer'
                }}
              >
                {t('widget.close', { defaultValue: 'Close' })}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
