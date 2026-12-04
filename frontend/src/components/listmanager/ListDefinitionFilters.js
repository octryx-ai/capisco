import React from 'react';
import { X, SortAsc, SortDesc } from 'lucide-react';

/** Status, creation-date and sort filters above the list definitions table. */
const ListDefinitionFilters = ({ filters, onFilterChange, onClear, totalElements }) => (
  <div
    className="rounded border p-4 space-y-3"
    style={{ background: 'var(--apb-surface)', borderColor: 'var(--apb-border)', marginBottom: '12px' }}
  >
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
      <div>
        <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
          Status
        </label>
        <select
          value={filters.status}
          onChange={(e) => onFilterChange('status', e.target.value)}
          className="input input-sm w-full"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
          <option value="ARCHIVED">Archived</option>
        </select>
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
          Created From
        </label>
        <input
          type="date"
          value={filters.dateFrom}
          onChange={(e) => onFilterChange('dateFrom', e.target.value)}
          className="input input-sm w-full"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
          Created To
        </label>
        <input
          type="date"
          value={filters.dateTo}
          onChange={(e) => onFilterChange('dateTo', e.target.value)}
          className="input input-sm w-full"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
          Sort By
        </label>
        <div className="flex items-center gap-1">
          <select
            value={filters.sortBy}
            onChange={(e) => onFilterChange('sortBy', e.target.value)}
            className="input input-sm flex-1"
          >
            <option value="name">Name</option>
            <option value="createdAt">Created Date</option>
            <option value="updatedAt">Updated Date</option>
          </select>
          <button
            type="button"
            onClick={() => onFilterChange('sortDir', filters.sortDir === 'asc' ? 'desc' : 'asc')}
            className="btn-secondary btn-sm"
            title={filters.sortDir === 'asc' ? 'Ascending' : 'Descending'}
          >
            {filters.sortDir === 'asc' ? <SortAsc className="h-3.5 w-3.5" /> : <SortDesc className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </div>

    <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: 'var(--apb-border)' }}>
      <span className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
        Total results: {totalElements}
      </span>
      <button
        type="button"
        onClick={onClear}
        className="btn-secondary btn-sm"
      >
        <X className="h-3.5 w-3.5 mr-1" />
        Clear Filters
      </button>
    </div>
  </div>
);

export default ListDefinitionFilters;
