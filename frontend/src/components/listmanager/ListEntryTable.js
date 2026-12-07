import React from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { listManagementService } from '../../services/listManagementService';
import { CxBadge, CxIconButton, CxTableCard } from '../ui/CxTable';
import ListPaginationBar from './ListPaginationBar';

const SYSTEM_ENTRY_COLUMNS = ['Tenant', 'From Date', 'To Date', 'Status', 'Created By', 'Created At', 'Updated By', 'Updated At'];

const toneOf = (status) => {
  switch (status) {
    case 'ACTIVE': return 'ok';
    case 'INACTIVE': return 'warn';
    case 'EXPIRED': return 'danger';
    default: return 'idle';
  }
};

const isNumeric = ({ columnType }) => columnType === 'INTEGER' || columnType === 'DECIMAL';

/** Entries of one list: its own columns, then the system columns, then edit/delete actions. */
const ListEntryTable = ({ columns, entries, searchTerm, pagination, onPageChange, onEdit, onDelete }) => {
  const headers = columns.map(column => ({
    label: column.columnName + (column.isRequired ? ' *' : ''),
    align: isNumeric(column) ? 'right' : 'left'
  }));
  const labels = new Set(headers.map(column => column.label));
  // Custom fields can share a name with metadata. Keep both headers distinct.
  const metadataLabel = name => {
    let label = name;
    for (let suffix = 1; labels.has(label); suffix += 1) {
      label = suffix === 1 ? `${name} (system)` : `${name} (system ${suffix})`;
    }
    labels.add(label);
    return label;
  };
  SYSTEM_ENTRY_COLUMNS.forEach(name => headers.push({ label: metadataLabel(name) }));
  headers.push({ label: metadataLabel('Actions'), align: 'right' });

  return (
    <div className="[&_table.cx-table]:table-auto">
      <CxTableCard caption="List entries" columns={headers} hasRows={entries.length > 0}
        empty={searchTerm ? 'No entries match your search' : 'No entries yet'}>
        {entries.map(entry => (
          <tr key={entry.id}>
            {columns.map((column, index) => {
              const value = listManagementService.formatColumnValue(entry.values?.[column.columnName], column.columnType);
              return (
                <td key={column.id} className={isNumeric(column) ? 'whitespace-nowrap text-right tabular-nums' : 'whitespace-nowrap'}>
                  {index === 0 ? <span className="cx-table__name">{value}</span> : value}
                </td>
              );
            })}
            <td className="whitespace-nowrap">
              {columns.length === 0 ? <span className="cx-table__name">{entry.tenantName || '—'}</span> : entry.tenantName || '—'}
            </td>
            <td className="whitespace-nowrap tabular-nums">{entry.fromDate || '—'}</td>
            <td className="whitespace-nowrap tabular-nums">{entry.toDate || '—'}</td>
            <td className="whitespace-nowrap"><CxBadge tone={toneOf(entry.status)}>{entry.status}</CxBadge></td>
            <td className="whitespace-nowrap">{entry.createdByName || '—'}</td>
            <td className="whitespace-nowrap tabular-nums">{entry.createdAt ? new Date(entry.createdAt).toLocaleDateString() : '—'}</td>
            <td className="whitespace-nowrap">{entry.updatedByName || '—'}</td>
            <td className="whitespace-nowrap tabular-nums">{entry.updatedAt ? new Date(entry.updatedAt).toLocaleDateString() : '—'}</td>
            <td className="whitespace-nowrap text-right">
              <div className="cx-table__actions">
                <CxIconButton label="Edit entry" icon={<Pencil size={13} aria-hidden="true" />} onClick={() => onEdit(entry)} />
                <CxIconButton label="Delete entry" icon={<Trash2 size={13} aria-hidden="true" />} onClick={() => onDelete(entry)} />
              </div>
            </td>
          </tr>
        ))}
      </CxTableCard>
      {pagination.totalPages > 1 && (
        <ListPaginationBar pagination={pagination} onPageChange={onPageChange} ariaLabel="Pagination" />
      )}
    </div>
  );
};

export default ListEntryTable;
