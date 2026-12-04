import type { TFunction } from 'i18next';
import { BookmarkPlus } from 'lucide-react';
import { SavedFilterSet } from '../shared/types';

interface SavedFilterPickerProps {
  savedFilterSets: SavedFilterSet[];
  showSavedFilters: boolean;
  t: TFunction<"translation", undefined>;
  onApplySavedFilter: (filterId: string) => void;
}

export function SavedFilterPicker({
  savedFilterSets,
  showSavedFilters,
  t,
  onApplySavedFilter,
}: SavedFilterPickerProps) {
  return (
    <>
      {/* Saved filters section */}
      {savedFilterSets.length > 0 && showSavedFilters && (
        <div style={{ padding: '8px 12px' }}>
          <div style={{ 
            fontSize: '14px', 
            fontWeight: 500, 
            color: 'var(--apb-muted)',
            marginBottom: '8px'
          }}>
            {t('filter.savedFilterSets', { defaultValue: 'Saved filter sets' })}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {savedFilterSets.map((filterSet) => (
              <button
                key={filterSet.id}
                onClick={() => onApplySavedFilter && onApplySavedFilter(filterSet.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '6px 10px',
                  backgroundColor: filterSet.bgColor,
                  color: filterSet.textColor,
                  border: `1px solid ${filterSet.borderColor}`,
                  borderRadius: 'var(--apb-radius-sm)',
                  cursor: 'pointer',
                  fontSize: '14px'
                }}
                title={filterSet.description || ''}
              >
                <BookmarkPlus size={14} style={{ marginRight: '6px' }} />
                {filterSet.name} 
                <span style={{ fontSize: '11px', color: 'var(--apb-muted)', marginLeft: '4px' }}>
                  ({filterSet.filters.length})
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
