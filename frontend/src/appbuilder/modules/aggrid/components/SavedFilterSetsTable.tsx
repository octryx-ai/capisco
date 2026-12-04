import type { TFunction } from 'i18next';
import React from 'react';
import { X, Edit, Trash2, Save, Check, Settings } from 'lucide-react';
import { SavedFilterSet } from '../shared/types';
import type { EditingSavedFilterSet } from './SavedFiltersManager';

interface SavedFilterSetsTableProps {
  filterSets: SavedFilterSet[];
  t: TFunction<"translation", undefined>;
  editingFilter: EditingSavedFilterSet;
  setEditingFilter: React.Dispatch<React.SetStateAction<EditingSavedFilterSet>>;
  onEditFilters: (filterSet: SavedFilterSet) => void;
  colorOptions: { bg: string; text: string; border: string; }[];
  updateFilterSet: (id: string, updates: Partial<SavedFilterSet>) => void;
  startEditing: (filterSet: SavedFilterSet) => void;
  deleteFilterSet: (id: string) => void;
}

export function SavedFilterSetsTable({
  filterSets,
  t,
  editingFilter,
  setEditingFilter,
  onEditFilters,
  colorOptions,
  updateFilterSet,
  startEditing,
  deleteFilterSet,
}: SavedFilterSetsTableProps) {
  return (
      <div style={{ 
        overflowY: 'auto',
        flex: 1,
        marginBottom: '16px',
        border: '1px solid var(--apb-border)',
        borderRadius: 'var(--apb-radius-sm)'
      }}>
        {filterSets.length === 0 ? (
          <div style={{ padding: '20px', textAlign: 'center', color: 'var(--apb-muted)' }}>
            {t('table.noSavedFilters', { defaultValue: "No saved filters present" })}
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ color: 'var(--apb-heading)',
    backgroundColor: 'var(--apb-surface-sunken)', borderBottom: '1px solid var(--apb-border)' }}>
                <th style={{ padding: '10px', textAlign: 'left', fontSize: '14px' }}>{t('builder.colName', { defaultValue: 'Name' })}</th>
                <th style={{ padding: '10px', textAlign: 'left', fontSize: '14px' }}>{t('widget.description', { defaultValue: "Description" })}</th>
                <th style={{ padding: '10px', textAlign: 'center', fontSize: '14px' }}>{t('filterSets.filter', { defaultValue: 'Filter' })}</th>
                <th style={{ padding: '10px', textAlign: 'center', fontSize: '14px' }}>{t('widget.colour', { defaultValue: "Colour" })}</th>
                <th style={{ padding: '10px', textAlign: 'center', fontSize: '14px' }}>{t('builder.colActions', { defaultValue: 'Actions' })}</th>
              </tr>
            </thead>
            <tbody>
              {filterSets.map(filterSet => (
                <tr key={filterSet.id} style={{ borderBottom: '1px solid var(--apb-border)' }}>
                  {/* Name column */}
                  <td style={{ padding: '10px', fontSize: '14px' }}>
                    {editingFilter?.id === filterSet.id ? (
                      <input
                        type="text"
                        value={editingFilter.name}
                        onChange={(e) => setEditingFilter({...editingFilter, name: e.target.value})}
                        style={{
                          width: '100%',
                          padding: '6px',
                          border: '1px solid var(--apb-border)',
                          borderRadius: 'var(--apb-radius-sm)',
                          fontSize: '14px'
                        }}
                      />
                    ) : (
                      filterSet.name
                    )}
                  </td>

                  {/* Description column */}
                  <td style={{ padding: '10px', fontSize: '14px' }}>
                    {editingFilter?.id === filterSet.id ? (
                      <input
                        type="text"
                        value={editingFilter.description || ''}
                        onChange={(e) => setEditingFilter({...editingFilter, description: e.target.value})}
                        style={{
                          width: '100%',
                          padding: '6px',
                          border: '1px solid var(--apb-border)',
                          borderRadius: 'var(--apb-radius-sm)',
                          fontSize: '14px'
                        }}
                      />
                    ) : (
                      filterSet.description || '-'
                    )}
                  </td>

                  {/* Filter count column */}
                  <td style={{ padding: '10px', textAlign: 'center', fontSize: '14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span>{filterSet.filters.length}</span>
                      {/* Add filter edit button */}
                      <button
                        onClick={() => onEditFilters(filterSet)}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          cursor: 'pointer',
                          color: 'var(--cs-accent)',
                          marginLeft: '6px'
                        }}
                        title={t('table.editFilter', { defaultValue: 'Edit the filter' })}
                      >
                        <Settings size={16} />
                      </button>
                    </div>
                  </td>

                  {/* Color selection column */}
                  <td style={{ padding: '10px', textAlign: 'center' }}>
                    {editingFilter?.id === filterSet.id ? (
                      <div style={{ display: 'flex', justifyContent: 'center', gap: '4px' }}>
                        {colorOptions.map((color, index) => (
                          <button
                            key={index}
                            onClick={() => setEditingFilter({
                              ...editingFilter, 
                              bgColor: color.bg,
                              textColor: color.text,
                              borderColor: color.border
                            })}
                            style={{
                              width: '24px',
                              height: '24px',
                              border: editingFilter.bgColor === color.bg ? `2px solid ${color.text}` : '1px solid var(--apb-border-field)',
                              borderRadius: 'var(--apb-radius-sm)',
                              backgroundColor: color.bg,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              padding: 0
                            }}
                          >
                            {editingFilter.bgColor === color.bg && (
                              <Check size={16} color={color.text} />
                            )}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div style={{
                        width: '24px',
                        height: '24px',
                        backgroundColor: filterSet.bgColor,
                        border: `1px solid ${filterSet.borderColor}`,
                        borderRadius: 'var(--apb-radius-sm)',
                        margin: '0 auto'
                      }} />
                    )}
                  </td>

                  {/* Actions column */}
                  <td style={{ padding: '10px', textAlign: 'center' }}>
                    {editingFilter?.id === filterSet.id ? (
                      <div style={{ display: 'flex', justifyContent: 'center', gap: '8px' }}>
                        <button
                          onClick={() => {
                            updateFilterSet(filterSet.id, { 
                              name: editingFilter.name,
                              description: editingFilter.description,
                              bgColor: editingFilter.bgColor,
                              textColor: editingFilter.textColor,
                              borderColor: editingFilter.borderColor
                            });
                            setEditingFilter(null);
                          }}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            cursor: 'pointer',
                            color: 'var(--cs-ok)',
                            display: 'flex'
                          }}
                          title={t('widget.save', { defaultValue: 'Save' })}
                        >
                          <Save size={18} />
                        </button>
                        <button
                          onClick={() => setEditingFilter(null)}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            cursor: 'pointer',
                            color: 'var(--cs-danger)',
                            display: 'flex'
                          }}
                          title={t('widget.cancel', { defaultValue: 'Cancel' })}
                        >
                          <X size={18} />
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', justifyContent: 'center', gap: '8px' }}>
                        <button
                          onClick={() => startEditing(filterSet)}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            cursor: 'pointer',
                            color: 'var(--apb-muted)',
                            display: 'flex'
                          }}
                          title={t('widget.edit', { defaultValue: 'Edit' })}
                        >
                          <Edit size={18} />
                        </button>
                        <button
                          onClick={() => deleteFilterSet(filterSet.id)}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            cursor: 'pointer',
                            color: 'var(--cs-danger)',
                            display: 'flex'
                          }}
                          title={t('widget.delete', { defaultValue: 'Delete' })}
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
  );
}
