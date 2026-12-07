import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Trash2, Settings, Eye, Share2 } from 'lucide-react';
import { CxBadge, CxIconButton, CxTableCard } from '../ui/CxTable';
import ListPaginationBar from './ListPaginationBar';

const toneOf = (status) => {
  switch (status) {
    case 'ACTIVE': return 'ok';
    case 'INACTIVE': return 'warn';
    default: return 'idle';
  }
};

/** Table of list definitions; a row click opens the list's entries. */
const ListDefinitionTable = ({
  listDefinitions, isAdmin, pagination, onPageChange, onListSelect,
  onManageColumns, onManageReleases, onEdit, onDelete
}) => {
  const { t } = useTranslation();
  const columns = [
    { label: t('lists.col.name', { defaultValue: 'List' }) },
    { label: t('lists.col.key', { defaultValue: 'Key' }), width: '17%' },
    { label: t('lists.col.entries', { defaultValue: 'Entries' }), align: 'right', width: '76px' },
    { label: t('lists.col.columns', { defaultValue: 'Columns' }), align: 'right', width: '82px' },
    ...(isAdmin ? [{ label: t('lists.col.tenant', { defaultValue: 'Tenant' }), width: '9%' }] : []),
    { label: t('lists.col.status', { defaultValue: 'Status' }), width: '90px' },
    { label: t('lists.col.created', { defaultValue: 'Created' }), width: '96px' },
    { label: t('lists.col.actions', { defaultValue: 'Actions' }), align: 'right', width: '184px' }
  ];
  return (
    <div>
      <CxTableCard caption={t('lists.col.name', { defaultValue: 'List' })} columns={columns}
        hasRows={listDefinitions.length > 0} empty={t('lists.empty.title', { defaultValue: 'No lists found' })}>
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
                className="text-left max-w-full"
                style={{ background: 'transparent', border: 0, padding: 0, cursor: 'pointer' }}
              >
                <span className="cx-table__name">{definition.name}</span>
              </button>
              {definition.description && (
                <span className="cx-table__desc block" title={definition.description}>
                  {definition.description}
                </span>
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
              <CxBadge tone={toneOf(definition.status)}>
                {t(`lists.status.${String(definition.status || '').toLowerCase()}`, {
                  defaultValue: definition.status
                })}
              </CxBadge>
            </td>
            <td className="tabular-nums whitespace-nowrap" style={{ color: 'var(--apb-muted)' }}>
              {definition.createdAt ? new Date(definition.createdAt).toLocaleDateString() : '—'}
            </td>
            <td style={{ textAlign: 'right' }}>
              <div className="cx-table__actions">
                <CxIconButton label={t('lists.viewEntries', { defaultValue: 'Entries' })} icon={<Eye size={13} aria-hidden="true" />}
                  onClick={() => onListSelect(definition)} />
                <CxIconButton label={t('lists.manageColumns', { defaultValue: 'Manage columns' })} icon={<Settings size={13} aria-hidden="true" />}
                  onClick={() => onManageColumns(definition)} />
                {isAdmin && (
                  <CxIconButton label={t('lists.manageReleases', { defaultValue: 'Which tenants hold this list' })} icon={<Share2 size={13} aria-hidden="true" />}
                  onClick={() => onManageReleases(definition)} />
                )}
                <CxIconButton label={t('lists.editDefinition', { defaultValue: 'Edit Definition' })} icon={<Pencil size={13} aria-hidden="true" />}
                  onClick={() => onEdit(definition)} />
                <CxIconButton label={t('lists.deleteDefinition', { defaultValue: 'Delete Definition' })} icon={<Trash2 size={13} aria-hidden="true" />}
                  onClick={() => onDelete(definition)} />
              </div>
            </td>
          </tr>
        ))}
      </CxTableCard>

      {pagination.totalPages > 1 && (
        <ListPaginationBar pagination={pagination} onPageChange={onPageChange} />
      )}
    </div>
  );
};

export default ListDefinitionTable;
