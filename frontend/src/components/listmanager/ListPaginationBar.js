import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/** Footer of a list table: the visible range and previous/next page buttons. */
const ListPaginationBar = ({ pagination, onPageChange, ariaLabel }) => (
  <div
    className="flex items-center justify-between px-4 py-2 border-t text-xs text-gray-500 dark:text-gray-400"
    style={{ background: 'var(--apb-surface-sunken)', borderColor: 'var(--apb-border)' }}
  >
    <span className="tabular-nums">
      Showing {pagination.page * pagination.size + 1}–
      {Math.min((pagination.page + 1) * pagination.size, pagination.totalElements)} of{' '}
      {pagination.totalElements}
    </span>
    <div className="flex items-center gap-1" aria-label={ariaLabel}>
      <button
        type="button"
        onClick={() => onPageChange(pagination.page - 1)}
        disabled={pagination.page === 0}
        className="cx-btn cx-btn--icon"
      >
        <ChevronLeft className="h-3.5 w-3.5" />
      </button>
      <span className="px-2 tabular-nums text-gray-700 dark:text-gray-300">
        {pagination.page + 1} / {pagination.totalPages}
      </span>
      <button
        type="button"
        onClick={() => onPageChange(pagination.page + 1)}
        disabled={pagination.page >= pagination.totalPages - 1}
        className="cx-btn cx-btn--icon"
      >
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
    </div>
  </div>
);

export default ListPaginationBar;
