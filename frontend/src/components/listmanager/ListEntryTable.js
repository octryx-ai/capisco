import React from 'react';
import { Edit, Trash2 } from 'lucide-react';
import { listManagementService } from '../../services/listManagementService';
import { Status } from '../ui';
import ListPaginationBar from './ListPaginationBar';

// System columns shown after the list's own ones; the ID comes first separately.
const SYSTEM_ENTRY_COLUMNS = [
  { name: 'Tenant', key: 'tenantName' },
  { name: 'From Date', key: 'fromDate' },
  { name: 'To Date', key: 'toDate' },
  { name: 'Status', key: 'status' },
  { name: 'Created By', key: 'createdByName' },
  { name: 'Created At', key: 'createdAt' },
  { name: 'Updated By', key: 'updatedByName' },
  { name: 'Updated At', key: 'updatedAt' }
];

const toneOf = (status) => {
  switch (status) {
    case 'ACTIVE': return 'ok';
    case 'INACTIVE': return 'warning';
    case 'EXPIRED': return 'error';
    default: return 'idle';
  }
};

/** Entries of one list: its own columns, then the system columns, then edit/delete actions. */
const ListEntryTable = ({ columns, entries, searchTerm, pagination, onPageChange, onEdit, onDelete }) => (
  <div className="cx-table-card">
    <div className="overflow-x-auto">
      {/* Columns are the list's own, so the table sizes to them and scrolls sideways. */}
      <table className="cx-table" style={{ tableLayout: 'auto' }}>
        <thead>
          <tr>
            <th scope="col">
              ID
            </th>
            {columns.map((column) => (
              <th key={column.id} scope="col">
                {column.columnName}
                {column.isRequired && <span className="text-red-500 ml-1">*</span>}
              </th>
            ))}
            {SYSTEM_ENTRY_COLUMNS.map((column) => (
              <th key={column.key} scope="col">
                {column.name}
              </th>
            ))}
            <th scope="col" style={{ textAlign: 'right' }}>
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.length > 0 ? (
            entries.map((entry) => (
              <tr key={entry.id}>
                <td className="whitespace-nowrap font-mono tabular-nums" style={{ color: 'var(--apb-muted)' }}>
                  {entry.id}
                </td>
                {columns.map((column) => (
                  <td
                    key={column.id}
                    className="whitespace-nowrap"
                  >
                    {listManagementService.formatColumnValue(entry.values?.[column.columnName], column.columnType)}
                  </td>
                ))}
                <td className="whitespace-nowrap" style={{ color: 'var(--apb-muted)' }}>
                  {entry.tenantName || '—'}
                </td>
                <td className="whitespace-nowrap tabular-nums" style={{ color: 'var(--apb-muted)' }}>
                  {entry.fromDate || '—'}
                </td>
                <td className="whitespace-nowrap tabular-nums" style={{ color: 'var(--apb-muted)' }}>
                  {entry.toDate || '—'}
                </td>
                <td className="whitespace-nowrap">
                  <Status tone={toneOf(entry.status)}>{entry.status}</Status>
                </td>
                <td className="whitespace-nowrap" style={{ color: 'var(--apb-muted)' }}>
                  {entry.createdByName || '—'}
                </td>
                <td className="whitespace-nowrap tabular-nums" style={{ color: 'var(--apb-muted)' }}>
                  {entry.createdAt ? new Date(entry.createdAt).toLocaleDateString() : '—'}
                </td>
                <td className="whitespace-nowrap" style={{ color: 'var(--apb-muted)' }}>
                  {entry.updatedByName || '—'}
                </td>
                <td className="whitespace-nowrap tabular-nums" style={{ color: 'var(--apb-muted)' }}>
                  {entry.updatedAt ? new Date(entry.updatedAt).toLocaleDateString() : '—'}
                </td>
                <td className="whitespace-nowrap" style={{ textAlign: 'right' }}>
                  <div className="cx-table__actions">
                    <button
                      type="button"
                      onClick={() => onEdit(entry)}
                      className="cx-btn cx-btn--icon"
                      title="Edit entry"
                    >
                      <Edit size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(entry)}
                      className="cx-btn cx-btn--icon cx-btn--danger"
                      title="Delete entry"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </td>
              </tr>
            ))
          ) : (
            <tr>
              {/* eslint-disable-next-line house/no-loose-chrome -- an empty state fills the table and wants the room */}
              <td colSpan={columns.length + SYSTEM_ENTRY_COLUMNS.length + 2} className="px-6 py-10 text-center">
                <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                  {searchTerm ? 'No entries match your search' : 'No entries yet'}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  {searchTerm ? 'Try adjusting your search query.' : 'Add an entry to populate this list.'}
                </p>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>

    {pagination.totalPages > 1 && (
      <ListPaginationBar pagination={pagination} onPageChange={onPageChange} ariaLabel="Pagination" />
    )}
  </div>
);

export default ListEntryTable;
