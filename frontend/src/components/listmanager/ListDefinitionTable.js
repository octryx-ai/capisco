import React from 'react';
import { useTranslation } from 'react-i18next';
import { Edit, Trash2, Settings, Eye, Share2 } from 'lucide-react';
import { Status } from '../ui';
import ListPaginationBar from './ListPaginationBar';

/*
 * A state is a dot and a word, not a coloured pill: the green comes to 3.33:1, so the word carries the meaning.
 * The dot only points at it.
 */
const toneOf = (status) => {
  switch (status) {
    case 'ACTIVE': return 'ok';
    case 'INACTIVE': return 'warning';
    case 'ARCHIVED': return 'idle';
    default: return 'idle';
  }
};

/** Table of list definitions; a row click opens the list's entries. */
const ListDefinitionTable = ({
  listDefinitions, isAdmin, pagination, onPageChange, onListSelect,
  onManageColumns, onManageReleases, onEdit, onDelete
}) => {
  const { t } = useTranslation();
  return (
    <div className="cx-table-card">
      <div className="overflow-x-auto">
        <table className="cx-table">
          <colgroup>
            <col style={{ width: '24%' }} />
            <col style={{ width: '17%' }} />
            <col style={{ width: '76px' }} />
            <col style={{ width: '82px' }} />
            {isAdmin && <col style={{ width: '9%' }} />}
            <col style={{ width: '90px' }} />
            <col style={{ width: '96px' }} />
            <col style={{ width: '170px' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">{t('lists.col.name', { defaultValue: 'List' })}</th>
              <th scope="col">{t('lists.col.key', { defaultValue: 'Key' })}</th>
              <th scope="col" style={{ textAlign: 'right' }}>{t('lists.col.entries', { defaultValue: 'Entries' })}</th>
              <th scope="col" style={{ textAlign: 'right' }}>{t('lists.col.columns', { defaultValue: 'Columns' })}</th>
              {isAdmin && <th scope="col">{t('lists.col.tenant', { defaultValue: 'Tenant' })}</th>}
              <th scope="col">{t('lists.col.status', { defaultValue: 'Status' })}</th>
              <th scope="col">{t('lists.col.created', { defaultValue: 'Created' })}</th>
              <th scope="col" style={{ textAlign: 'right' }}>{t('lists.col.actions', { defaultValue: 'Actions' })}</th>
            </tr>
          </thead>
          <tbody>
            {listDefinitions.map((definition) => (
              <tr
                key={definition.id}
                className="cx-row--link"
                onClick={(e) => {
                  // The whole row opens the list; the buttons in it do their own thing.
                  if (e.target.closest('button, a, input, select')) return;
                  onListSelect(definition);
                }}
              >
                <td>
                  <button
                    type="button"
                    onClick={() => onListSelect(definition)}
                    className="cx-table__name text-left max-w-full"
                    style={{ background: 'transparent', border: 0, padding: 0, cursor: 'pointer' }}
                  >
                    {definition.name}
                  </button>
                  {definition.description && (
                    <div className="cx-table__desc" title={definition.description}>
                      {definition.description}
                    </div>
                  )}
                </td>
                <td>
                  {definition.uniqueIdentifier ? (
                    <code
                      className="text-xs font-mono truncate block"
                      style={{ color: 'var(--apb-text)' }}
                      title={definition.uniqueIdentifier}
                    >
                      {definition.uniqueIdentifier}
                    </code>
                  ) : (
                    <span style={{ color: 'var(--apb-muted)' }}>—</span>
                  )}
                </td>
                <td className="tabular-nums whitespace-nowrap" style={{ textAlign: 'right' }}>
                  {definition.entryCount || 0}
                </td>
                <td className="tabular-nums whitespace-nowrap" style={{ textAlign: 'right' }}>
                  {definition.columnCount ?? definition.columnDefinitions?.length ?? 0}
                </td>
                {isAdmin && (
                  <td className="whitespace-nowrap" style={{ color: 'var(--apb-muted)' }}>
                    {definition.tenantName || '—'}
                  </td>
                )}
                <td className="whitespace-nowrap">
                  <Status tone={toneOf(definition.status)}>
                    {t(`lists.status.${String(definition.status || '').toLowerCase()}`, {
                      defaultValue: definition.status
                    })}
                  </Status>
                </td>
                <td className="tabular-nums whitespace-nowrap" style={{ color: 'var(--apb-muted)' }}>
                  {definition.createdAt ? new Date(definition.createdAt).toLocaleDateString() : '—'}
                </td>
                <td style={{ textAlign: 'right' }}>
                  <div className="cx-table__actions">
                    <button
                      type="button"
                      onClick={() => onListSelect(definition)}
                      className="cx-btn cx-btn--icon"
                      title={t('lists.viewEntries', { defaultValue: 'Entries' })}
                    >
                      <Eye size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onManageColumns(definition)}
                      className="cx-btn cx-btn--icon"
                      title={t('lists.manageColumns', { defaultValue: 'Manage columns' })}
                    >
                      <Settings size={13} />
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => onManageReleases(definition)}
                        className="cx-btn cx-btn--icon"
                        title={t('lists.manageReleases', { defaultValue: 'Which tenants hold this list' })}
                      >
                        <Share2 size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onEdit(definition)}
                      className="cx-btn cx-btn--icon"
                      title={t('lists.editDefinition', { defaultValue: 'Edit Definition' })}
                    >
                      <Edit size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(definition)}
                      className="cx-btn cx-btn--icon cx-btn--danger"
                      title={t('lists.deleteDefinition', { defaultValue: 'Delete Definition' })}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pagination.totalPages > 1 && (
        <ListPaginationBar pagination={pagination} onPageChange={onPageChange} />
      )}
    </div>
  );
};

export default ListDefinitionTable;
