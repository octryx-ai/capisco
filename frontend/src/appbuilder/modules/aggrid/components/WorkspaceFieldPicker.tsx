import React, { useId, useRef, useState } from 'react';
import { CalendarDays, Check, ChevronRight, Hash, ListFilter, Search, SearchX, ToggleLeft, Type, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { FilterBarProps } from './FilterBar';
import { getColumnType, requiredFilterTemplates } from '../shared/gridColumnDefinitions';
import './WorkspaceFieldPicker.css';
import { usesReferenceChoices } from '../utils/filterPresentation';

type Props = Pick<FilterBarProps, 'columns' | 'columnConfigs' | 'columnDataTypes' | 'standardFilters' | 'activeFilters' | 'enforceRequired'> & {
  columnDisplay: (column: string) => string;
  onSelect: (column: string) => void;
  onClose: () => void;
};

/** The table supplies permitted fields; this surface only helps find and edit them. */
export function WorkspaceFieldPicker({
  columns = [],
  columnConfigs = {},
  columnDataTypes = {},
  standardFilters = [],
  activeFilters,
  enforceRequired,
  columnDisplay,
  onSelect,
  onClose
}: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const resultId = useId();
  const normalized = query.trim().toLocaleLowerCase();
  const required = new Set(requiredFilterTemplates(standardFilters, enforceRequired).map(filter => filter.column));
  const fields = Array.from(new Set(columns))
    .map(column => {
      const config = columnConfigs[column];
      const type = getColumnType(column, columnConfigs, columnDataTypes);
      const choice = usesReferenceChoices(config || {}, type) || config?.useCustomRenderer === 'tenant';
      const kind = choice
        ? 'choice'
        : ['date', 'timestamp', 'datetime'].includes(type)
          ? 'time'
          : ['number', 'integer', 'decimal', 'currency', 'percent'].includes(type)
            ? 'number'
            : type === 'boolean'
              ? 'boolean'
              : 'text';
      const label = columnDisplay(column);
      return { column, label, kind, active: activeFilters.some(filter => filter.column === column), required: required.has(column) };
    })
    .filter(field => !normalized || `${field.column} ${field.label}`.toLocaleLowerCase().includes(normalized));
  const typeMeta = {
    time: { icon: CalendarDays, label: t('filter.workspace.picker.time', { defaultValue: 'Date & time' }) },
    choice: { icon: ListFilter, label: t('filter.workspace.picker.choice', { defaultValue: 'Choice' }) },
    number: { icon: Hash, label: t('filter.workspace.picker.number', { defaultValue: 'Number' }) },
    boolean: { icon: ToggleLeft, label: t('filter.workspace.picker.boolean', { defaultValue: 'Yes / No' }) },
    text: { icon: Type, label: t('filter.workspace.picker.text', { defaultValue: 'Text' }) }
  };
  const moveFocus = (event: React.KeyboardEvent, column?: string) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    // Home/End retain normal text-editing behavior in the search input.
    if (!column && event.key !== 'ArrowDown') return;
    const buttons = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('button[data-column-field]') || []);
    if (!buttons.length) return;
    event.preventDefault();
    const index = buttons.findIndex(button => button.dataset.columnField === column);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : index + (event.key === 'ArrowUp' ? -1 : 1);
    if (next < 0) searchRef.current?.focus();
    else buttons[Math.min(next, buttons.length - 1)]?.focus();
  };
  return (
    <div className="apb-field-picker">
      <div className="apb-field-picker-header" data-testid="filter-column-picker-header">
        <span className="apb-field-picker-heading">
          <ListFilter size={17} aria-hidden="true" />
          {t('filter.workspace.picker.title', { defaultValue: 'Add filter' })}
        </span>
        <button
          type="button"
          className="apb-field-picker-icon-button"
          onClick={onClose}
          aria-label={t('filter.workspace.picker.close', { defaultValue: 'Close field picker' })}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="apb-field-picker-search">
        <Search size={16} aria-hidden="true" />
        <input
          ref={searchRef}
          type="search"
          data-testid="filter-column-picker-search"
          value={query}
          onChange={event => setQuery(event.target.value)}
          onKeyDown={event => moveFocus(event)}
          aria-label={t('filter.workspace.picker.search', { defaultValue: 'Search fields' })}
          placeholder={t('filter.workspace.picker.search', { defaultValue: 'Search fields' })}
          aria-describedby={resultId}
        />
        {query && (
          <button
            type="button"
            className="apb-field-picker-icon-button"
            onClick={() => {
              setQuery('');
              searchRef.current?.focus();
            }}
            aria-label={t('filter.workspace.picker.clear', { defaultValue: 'Clear search' })}
          >
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="apb-field-picker-list" data-testid="filter-column-picker-list" ref={listRef}>
        {[true, false].map(active => {
          const group = fields.filter(field => field.active === active);
          if (!group.length) return null;
          return (
            <div className="apb-field-picker-group" key={String(active)}>
              <div className="apb-field-picker-group-title">
                <span>
                  {active
                    ? t('filter.workspace.picker.active', { defaultValue: 'Already active' })
                    : t('filter.workspace.picker.available', { defaultValue: 'Available fields' })}
                </span>
                <span>{group.length}</span>
              </div>
              {group.map(field => {
                const { icon: Icon, label: typeLabel } = typeMeta[field.kind as keyof typeof typeMeta];
                return (
                  <button
                    type="button"
                    key={field.column}
                    className="apb-field-picker-option"
                    data-column-field={field.column}
                    data-active={field.active || undefined}
                    aria-label={field.label}
                    aria-description={[
                      typeLabel,
                      ...[
                        field.required ? t('filter.workspace.picker.required', { defaultValue: 'Required' }) : '',
                        field.active ? t('filter.workspace.picker.edit', { defaultValue: 'Edit active filter' }) : ''
                      ].filter(Boolean)
                    ].join(' · ')}
                    onKeyDown={event => moveFocus(event, field.column)}
                    onClick={() => onSelect(field.column)}
                  >
                    <span className="apb-field-picker-type-icon">
                      <Icon size={16} aria-hidden="true" />
                    </span>
                    <span className="apb-field-picker-option-label">{field.label}</span>
                    {field.required && <span className="apb-field-picker-required">{t('filter.workspace.picker.required', { defaultValue: 'Required' })}</span>}
                    <span className="apb-field-picker-type">{typeLabel}</span>
                    <span className="apb-field-picker-state">
                      {field.active ? <Check size={16} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
        {!fields.length && (
          <div className="apb-field-picker-empty">
            <SearchX size={23} aria-hidden="true" />
            <strong>{t('filter.workspace.picker.empty', { defaultValue: 'No matching field' })}</strong>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                searchRef.current?.focus();
              }}
            >
              {t('filter.workspace.picker.clear', { defaultValue: 'Clear search' })}
            </button>
          </div>
        )}
      </div>
      <div className="apb-field-picker-footer" id={resultId} role="status">
        <span>
          {fields.length} {t('filter.workspace.picker.fields', { defaultValue: 'fields' })}
        </span>
        <span>
          <kbd>Esc</kbd> {t('filter.workspace.picker.closeShort', { defaultValue: 'Close' })}
        </span>
      </div>
    </div>
  );
}
