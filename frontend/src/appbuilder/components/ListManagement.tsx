import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Edit, Trash2, X as XIcon, Image as ImageIcon } from 'lucide-react';
import { IconLibraryDialog } from '../icons/IconLibraryDialog';
import MappingListService, { MappingListDto, setAuthContext } from '../services/MappingListService';
import { forgetMappingLists } from '../services/mappingListCache';
import { MappingListEditor } from './MappingListEditor';
import { useAuth } from '../../context/AuthContext';
import { DialogShell, PageHeader } from '../../components/ui';
import '../../components/ui/capisco-tables.css';
import useBuilderWorkspace from '../../components/WorkspaceOwnership/useBuilderWorkspace';
import BuilderWorkspaceLabel from '../../components/WorkspaceOwnership/BuilderWorkspaceLabel';
import OwnedGroups from '../../components/WorkspaceOwnership/OwnedGroups';
import OwnerBadge from '../../components/WorkspaceOwnership/OwnerBadge';
import useRequestedEditorTarget from '../../components/WorkspaceSettings/useRequestedEditorTarget';

/**
 * The reference lists (mapping lists): the installation's vocabularies, i.e. the values something may hold, such as
 * country codes or priority levels. Table columns render through them; the layout follows the other admin pages.
 */
export const ListManagement: React.FC = () => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth();
  const [mappingLists, setMappingLists] = useState<MappingListDto[]>([]);
  const [filteredLists, setFilteredLists] = useState<MappingListDto[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [editingList, setEditingList] = useState<MappingListDto | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<MappingListDto | null>(null);
  /* The icon library sits with the reference lists: their entries name icon keys. */
  const [showIcons, setShowIcons] = useState(false);

  const mappingTypes = MappingListService.getDefaultMappingTypes();

  // Set auth context for the service
  useEffect(() => {
    setAuthContext(getBackendUrl, getApiHeaders);
  }, [getBackendUrl, getApiHeaders]);

  const builder = useBuilderWorkspace();
  useEffect(() => {
    if (!builder.loading) loadMappingLists();
  }, [builder.loading, builder.workspaceId]);

  const loadMappingLists = async () => {
    try {
      setIsLoading(true);
      const lists = await MappingListService.getAllMappingLists(builder.workspaceId);
      setMappingLists(lists);
      setError(null);
    } catch (err) {
      setError(t('lists.loadFailed', { defaultValue: 'Loading the lists failed' }));
      console.error('Error loading mapping lists:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const filterLists = useCallback(() => {
    let filtered = mappingLists;

    if (selectedType !== 'all') {
      filtered = filtered.filter(list => list.type === selectedType);
    }

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(list => list.name.toLowerCase().includes(query) || (list.description && list.description.toLowerCase().includes(query)));
    }

    setFilteredLists(filtered);
  }, [mappingLists, searchQuery, selectedType]);

  useEffect(() => {
    filterLists();
  }, [filterLists]);

  const handleCreateNew = () => {
    setEditingList(null);
    setShowEditor(true);
  };

  const handleEdit = (list: MappingListDto) => {
    setEditingList(list);
    setShowEditor(true);
  };

  useRequestedEditorTarget(!isLoading && !builder.loading, target => {
    const list = target === 'new' ? null : mappingLists.find(item => item.id === target);
    if (target === 'new') handleCreateNew();
    else if (list) handleEdit(list);
  });

  // No window.confirm/alert: our own dialog (browser popups are sometimes suppressed)
  const handleDelete = async (list: MappingListDto) => {
    try {
      await MappingListService.deleteMappingList(list.id!);
      // The tiles read their lists through a cache. Without this the deleted
      // list would keep resolving values until the application is reloaded.
      forgetMappingLists(String(list.id));
      await loadMappingLists();
    } catch (err) {
      setError(t('lists.deleteFailed', { defaultValue: 'Deleting the list failed' }));
      console.error('Error deleting mapping list:', err);
    } finally {
      setConfirmDelete(null);
    }
  };

  const handleSave = async (listData: MappingListDto) => {
    try {
      if (editingList && editingList.id) {
        await MappingListService.updateMappingList(editingList.id, listData);
        // Whoever changes an entry wants to see the change in the tiles - the
        // cache in front of the read path has to let go of this list.
        forgetMappingLists(String(editingList.id));
      } else {
        await MappingListService.createMappingList({ ...listData, workspaceId: builder.workspaceId });
      }
      await loadMappingLists();
      setShowEditor(false);
      setEditingList(null);
    } catch (err) {
      setError(t('lists.saveFailed', { defaultValue: 'Saving the list failed' }));
      console.error('Error saving mapping list:', err);
    }
  };

  const handleCancel = () => {
    setShowEditor(false);
    setEditingList(null);
  };

  const getTypeLabel = (type: string) => {
    const typeConfig = mappingTypes.find(t2 => t2.value === type);
    return typeConfig ? typeConfig.label : type;
  };

  return (
    <div>
      {/* The editor is a dialog over the list, like every other admin editor. */}
      {showEditor && <MappingListEditor mappingList={editingList} onSave={handleSave} onCancel={handleCancel} />}
      {showIcons && <IconLibraryDialog open={showIcons} onClose={() => setShowIcons(false)} />}
      {/* The compact Capisco header: title, count, search and type filter, actions. */}
      <PageHeader
        title={t('referenceLists.title', { defaultValue: 'Reference lists' })}
        description={t('referenceLists.subtitle', {
          defaultValue: 'The shared vocabularies that table columns, list columns and rules draw their values from'
        })}
        count={isLoading ? undefined : filteredLists.length}
        search={{
          value: searchQuery,
          onChange: setSearchQuery,
          placeholder: t('lists.searchPlaceholder', { defaultValue: 'Search lists...' })
        }}
        filters={
          <select
            value={selectedType}
            onChange={e => setSelectedType(e.target.value)}
            className="admin-directory-select"
            aria-label={t('lists.colType', { defaultValue: 'Type' })}
          >
            <option value="all">{t('lists.allTypes', { defaultValue: 'All types' })}</option>
            {mappingTypes.map(type => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        }
      >
        <BuilderWorkspaceLabel picked={builder.picked} workspace={builder.pickedWorkspace} />
        <button type="button" onClick={() => setShowIcons(true)} className="cx-btn" data-action="icon-library">
          <ImageIcon size={13} />
          {t('iconLibrary.open', { defaultValue: 'Icon library' })}
        </button>
        <button type="button" onClick={handleCreateNew} className="cx-btn cx-btn--primary">
          <Plus size={13} />
          {t('lists.newList', { defaultValue: 'New list' })}
        </button>
      </PageHeader>

      {/* Error Message */}
      {error && (
        <div className="admin-directory-notice admin-directory-notice--error" role="alert">
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => setError(null)} className="cx-btn cx-btn--icon" aria-label={t('common.close', { defaultValue: 'Close' })}>
            <XIcon size={13} />
          </button>
        </div>
      )}

      {/* Table aligned with the other admin pages */}
      <div className="cx-table-card">
        <div className="overflow-x-auto">
          <table className="cx-table admin-directory-table">
            <colgroup>
              <col style={{ width: '32%' }} />
              <col style={{ width: '120px' }} />
              <col />
              <col style={{ width: '84px' }} />
              <col style={{ width: '104px' }} />
              <col style={{ width: '80px' }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">{t('lists.colName', { defaultValue: 'Name' })}</th>
                <th scope="col">{t('lists.colType', { defaultValue: 'Type' })}</th>
                <th scope="col">{t('lists.colDescription', { defaultValue: 'Description' })}</th>
                <th scope="col" style={{ textAlign: 'right' }}>
                  {t('lists.colEntries', { defaultValue: 'Entries' })}
                </th>
                <th scope="col">{t('lists.colUpdated', { defaultValue: 'Updated' })}</th>
                <th scope="col">
                  <span className="sr-only">{t('builder.colActions', { defaultValue: 'Actions' })}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr className="admin-directory-empty-row">
                  <td colSpan={6}>
                    <div className="admin-directory-empty">
                      <p className="admin-directory-empty__text">{t('lists.loading', { defaultValue: 'Loading lists...' })}</p>
                    </div>
                  </td>
                </tr>
              ) : filteredLists.length === 0 ? (
                <tr className="admin-directory-empty-row">
                  <td colSpan={6}>
                    <div className="admin-directory-empty">
                      <p className="admin-directory-empty__title">
                        {searchQuery || selectedType !== 'all'
                          ? t('lists.noResults', { defaultValue: 'No lists match the search or filter.' })
                          : t('lists.empty', { defaultValue: 'No lists yet. Create the first one.' })}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                <OwnedGroups items={filteredLists} picked={builder.picked} colSpan={6} render={list => (
                  <tr key={list.id}>
                    <td>
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={() => handleEdit(list)}
                          className="cx-table__name text-left"
                          style={{ background: 'transparent', border: 0, padding: 0, cursor: 'pointer', minWidth: 0 }}
                          title={list.name}
                        >
                          {list.name}
                        </button>
                        {list.isSystem && <span className="cx-badge cx-badge--sm">{t('lists.systemBadge', { defaultValue: 'System' })}</span>}
                        <OwnerBadge item={{ ...list, id: list.id ?? 0 }} kind="mapping-list" workspaces={builder.workspaces}
                          admin={builder.admin} onChanged={loadMappingLists} />
                      </div>
                    </td>
                    <td>
                      <span className="cx-badge cx-badge--sm">{getTypeLabel(list.type)}</span>
                    </td>
                    <td className="admin-directory-muted" title={list.description || ''}>
                      <span className="admin-directory-truncate">{list.description || '—'}</span>
                    </td>
                    <td className="admin-directory-num" style={{ textAlign: 'right' }}>
                      {list.items?.length || 0}
                    </td>
                    <td className="admin-directory-num admin-directory-muted" style={{ fontSize: 12 }}>
                      {list.updatedAt ? new Date(list.updatedAt).toLocaleDateString() : '—'}
                    </td>
                    <td className="admin-directory-actions-cell">
                      <div className="cx-table__actions">
                        <button
                          type="button"
                          onClick={() => handleEdit(list)}
                          className="cx-btn cx-btn--icon"
                          title={t('common.edit', { defaultValue: 'Edit' })}
                        >
                          <Edit size={13} />
                        </button>
                        {!list.isSystem && (
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(list)}
                            className="cx-btn cx-btn--icon cx-btn--danger"
                            title={t('common.delete', { defaultValue: 'Delete' })}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )} />
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete confirmation */}
      {confirmDelete && (
        <DialogShell onClose={() => setConfirmDelete(null)} width="28rem" labelledBy="listmanagement-dialog-title" role="alertdialog">
          <div className="p-6">
            <h2 id="listmanagement-dialog-title" className="text-base font-semibold text-gray-900 mb-2">
              {t('lists.deleteTitle', { defaultValue: 'Delete list' })}
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">
              {t('lists.deleteText', { defaultValue: 'Delete "{{name}}"? Columns and filters using this list lose their mapping.', name: confirmDelete.name })}
            </p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirmDelete(null)} className="btn-secondary">
                {t('common.cancel', { defaultValue: 'Cancel' })}
              </button>
              <button onClick={() => handleDelete(confirmDelete)} className="btn-danger">
                {t('common.delete', { defaultValue: 'Delete' })}
              </button>
            </div>
          </div>
        </DialogShell>
      )}
    </div>
  );
};
