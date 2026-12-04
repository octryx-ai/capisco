import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toSqlExpression } from '../utils/timeExpression';
import { X, Save, Filter } from 'lucide-react';
import { FilterTag, SavedFilterSet, SavedFilterItem } from '../shared/types';
import { translate } from '../../../utils/translate';

interface SaveFilterDialogProps {
  activeFilters: FilterTag[];
  onSave: (filterSet: Omit<SavedFilterSet, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onCancel: () => void;
}

export const SaveFilterDialog: React.FC<SaveFilterDialogProps> = ({ activeFilters, onSave, onCancel }) => {
  const { t, i18n } = useTranslation();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const handleSave = () => {
    if (!name) return;

    // Convert active filters to saved filter items
    const filterItems: SavedFilterItem[] = activeFilters.map(filter => {
      if (filter.filterType === 'inRange' && typeof filter.value === 'object') {
        // Range/between filter
        return {
          column: filter.column,
          type: filter.type,
          filterType: 'inRange',
          value: filter.value,
          valueFrom: filter.value.from,
          valueTo: filter.value.to
        };
      } else {
        // Standard filter
        return {
          column: filter.column,
          value: filter.value,
          type: filter.type,
          filterType: filter.filterType || 'equals'
        };
      }
    });

    onSave({
      name,
      description,
      filters: filterItems,
      bgColor: '#F3F4F6', // Default background color
      textColor: '#4a5058', // Default text color
      borderColor: 'var(--apb-border-field)' // Default border color
    });
  };

  // Helper function to format filter values for display
  const formatFilterValue = (filter: FilterTag): string => {
    const { type, value, filterType } = filter;

    if (value === null || value === undefined) {
      return translate('widget.emptyValue', 'Empty');
    }

    // Handle relative timestamp configurations
    if (type === 'timestamp' && typeof value === 'object' && value.type === 'relative') {
      const fromSql = toSqlExpression(value.from);
      const toSql = toSqlExpression(value.to);
      return `${fromSql} <> ${toSql}`;
    }

    // Display format for range/between filters
    if (filterType === 'inRange' && typeof value === 'object') {
      const fromValue = value.from;
      const toValue = value.to;

      if (fromValue && toValue) {
        if (type === 'date' || type === 'datetime' || type === 'timestamp') {
          const fromDate = new Date(fromValue);
          const toDate = new Date(toValue);
          const dateFormat =
            type === 'date'
              ? { day: '2-digit' as const, month: '2-digit' as const, year: 'numeric' as const }
              : { day: '2-digit' as const, month: '2-digit' as const, year: 'numeric' as const, hour: '2-digit' as const, minute: '2-digit' as const };
          return `${fromDate.toLocaleDateString(i18n?.resolvedLanguage || i18n?.language, dateFormat)} <> ${toDate.toLocaleDateString(i18n?.resolvedLanguage || i18n?.language, dateFormat)}`;
        }
        return `${fromValue} <> ${toValue}`;
      } else if (fromValue) {
        return `> ${fromValue}`;
      } else if (toValue) {
        return `< ${toValue}`;
      }
      return '';
    }

    const filterSymbol =
      filterType === 'equals'
        ? '='
        : filterType === 'notEqual'
          ? '≠'
          : filterType === 'contains'
            ? '∋'
            : filterType === 'startsWith'
              ? '↱'
              : filterType === 'endsWith'
                ? '↰'
                : filterType === 'greaterThan'
                  ? '>'
                  : filterType === 'lessThan'
                    ? '<'
                    : '';

    return `${filterSymbol} ${value?.toString() || ''}`;
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 1000
      }}
    >
      <div
        style={{
          backgroundColor: 'var(--apb-surface)',
          borderRadius: 'var(--apb-radius)',
          width: '100%',
          maxWidth: '500px',
          padding: '20px',
          boxShadow: 'var(--apb-shadow-float)'
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '16px'
          }}
        >
          <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>{t('table.saveFilterSet', { defaultValue: 'Save the filter set' })}</h3>
          <button
            onClick={onCancel}
            style={{
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              color: 'var(--apb-muted)'
            }}
          >
            <X size={20} />
          </button>
        </div>

        <div style={{ marginBottom: '16px' }}>
          <label
            style={{
              display: 'block',
              fontSize: '14px',
              fontWeight: 500,
              marginBottom: '4px'
            }}
          >
            {t('filterSets.nameRequired', { defaultValue: 'Name*' })}
          </label>
          <input
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder={t('filterSets.namePlaceholder', { defaultValue: 'e.g. My most important filters' })}
            style={{
              width: '100%',
              padding: '8px 12px',
              border: '1px solid var(--apb-border)',
              borderRadius: 'var(--apb-radius-sm)',
              fontSize: '14px'
            }}
          />
        </div>

        <div style={{ marginBottom: '16px' }}>
          <label
            style={{
              display: 'block',
              fontSize: '14px',
              fontWeight: 500,
              marginBottom: '4px'
            }}
          >
            {t('widget.descriptionOptional', { defaultValue: 'Description (optional)' })}
          </label>
          <textarea
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder={t('table.filterSetDescription', { defaultValue: 'Description of the filter set' })}
            style={{
              width: '100%',
              padding: '8px 12px',
              border: '1px solid var(--apb-border)',
              borderRadius: 'var(--apb-radius-sm)',
              fontSize: '14px',
              minHeight: '80px',
              resize: 'vertical'
            }}
          />
        </div>

        <div style={{ marginBottom: '20px' }}>
          <div
            style={{
              fontSize: '14px',
              fontWeight: 500,
              marginBottom: '8px',
              display: 'flex',
              alignItems: 'center'
            }}
          >
            <Filter size={16} style={{ marginRight: '8px' }} />
            {t('filterSets.includedFilters', { defaultValue: 'Included filters ({{n}})', n: activeFilters.length })}
          </div>
          <div
            style={{
              border: '1px solid var(--apb-border)',
              borderRadius: 'var(--apb-radius-sm)',
              padding: '8px',
              maxHeight: '150px',
              overflow: 'auto'
            }}
          >
            {activeFilters.map((filter, index) => (
              <div
                key={index}
                style={{
                  padding: '4px 8px',
                  backgroundColor: index % 2 === 0 ? 'var(--apb-surface-sunken)' : 'var(--apb-surface)',
                  color: 'var(--apb-text)',
                  fontSize: '14px'
                }}
              >
                <span style={{ fontWeight: 500 }}>{filter.columnDisplayName}:</span> {formatFilterValue(filter)}
              </div>
            ))}

            {activeFilters.length === 0 && (
              <div style={{ padding: '8px', color: 'var(--apb-muted)', textAlign: 'center' }}>
                {t('table.noActiveFilters', { defaultValue: 'No active filters present' })}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button
            onClick={onCancel}
            style={{
              padding: '8px 16px',
              backgroundColor: 'var(--apb-surface-alt)',
              color: 'var(--apb-text)',
              border: '1px solid var(--apb-border)',
              borderRadius: 'var(--apb-radius-sm)',
              cursor: 'pointer',
              fontSize: '14px'
            }}
          >
            {t('widget.cancel', { defaultValue: 'Cancel' })}
          </button>
          <button
            onClick={handleSave}
            disabled={!name || activeFilters.length === 0}
            style={{
              padding: '8px 16px',
              backgroundColor: name && activeFilters.length > 0 ? 'var(--cs-accent)' : 'var(--apb-surface-alt)',
              color: name && activeFilters.length > 0 ? 'var(--cs-on-accent, #fff)' : 'var(--apb-muted)',
              border: 'none',
              borderRadius: 'var(--apb-radius-sm)',
              cursor: name && activeFilters.length > 0 ? 'pointer' : 'not-allowed',
              fontSize: '14px',
              display: 'flex',
              alignItems: 'center'
            }}
          >
            <Save size={16} style={{ marginRight: '8px' }} />
            {t('widget.save', { defaultValue: 'Save' })}
          </button>
        </div>
      </div>
    </div>
  );
};
