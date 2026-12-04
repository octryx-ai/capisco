import React, { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookmarkPlus, ChevronDown, Filter, Plus, RotateCcw, Save, Search, Settings, X } from 'lucide-react';
import type { FilterBarProps } from './FilterBar';
import type { FilterTag } from '../shared/types';
import { requiredFilterTemplates } from '../shared/gridColumnDefinitions';
import { SystemFilterTabs } from './SystemFilterTabs';
import { useMappingItems } from '../../../services/mappingListCache';
import { referenceFilterLabel } from '../utils/filterPresentation';
import { resolveI18n } from '../../../utils/textResolve';
import { cssColor, surfaceStyle, useDarkMode } from '../../../utils/surface';
import './WorkspaceFilterBar.css';
import { Dialog } from '../../../../components/ui';

/** Presentation only. The table owns conditions, persistence, validation and execution. */
type Props = FilterBarProps & {
  addButtonRef: React.RefObject<HTMLButtonElement>;
  picker: React.ReactNode;
  pickerId: string;
  pickerOpen: boolean;
  onTogglePicker: () => void;
  columnDisplay: (column: string) => string;
};

function FilterValue({ filter, mappingListId, id }: { filter: FilterTag; mappingListId?: string; id: string }) {
  const { t, i18n } = useTranslation();
  const items = useMappingItems(mappingListId || '');
  const value = filter.value;
  const period = (edge: any): string => {
    const unit = t(`filter.unit.${edge?.unit || 'days'}`, { defaultValue: edge?.unit || 'days' });
    switch (edge?.type) {
      case 'Last':
        return t('filter.workspace.period.past', { defaultValue: 'past {{amount}} {{unit}}', amount: edge.amount, unit });
      case 'Next':
        return t('filter.workspace.period.next', { defaultValue: 'next {{amount}} {{unit}}', amount: edge.amount, unit });
      case 'Now':
        return t('filter.workspace.period.now', { defaultValue: 'now' });
      case 'Today':
        return t('filter.workspace.period.today', { defaultValue: 'today' });
      case 'Yesterday':
        return t('filter.workspace.period.yesterday', { defaultValue: 'yesterday' });
      case 'Tomorrow':
        return t('filter.workspace.period.tomorrow', { defaultValue: 'tomorrow' });
      case 'Fixed':
        return date(edge.value);
      case 'PageTimestamp':
        return t('filter.workspace.period.reference', { defaultValue: 'reference time' });
      default:
        return t('filter.workspace.custom', { defaultValue: 'Custom' });
    }
  };
  const date = (raw: unknown): string => {
    const parsed = new Date(String(raw));
    return Number.isNaN(parsed.getTime())
      ? String(raw ?? '')
      : parsed.toLocaleString(i18n.resolvedLanguage || i18n.language || 'en', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          ...(filter.type === 'date' ? {} : { hour: '2-digit', minute: '2-digit' })
        });
  };
  let label: string;
  if (filter.displayValue) {
    label = resolveI18n(filter.displayValue, t);
  } else if (value && typeof value === 'object' && value.type === 'relative') {
    label =
      value.from?.type === 'Last' && value.to?.type === 'Now'
        ? t('filter.workspace.period.last', {
            defaultValue: 'Last {{amount}} {{unit}}',
            amount: value.from.amount,
            unit: t(`filter.unit.${value.from.unit}`, { defaultValue: value.from.unit })
          })
        : `${period(value.from)} – ${period(value.to)}`;
  } else if (value && typeof value === 'object' && ('from' in value || 'to' in value)) {
    const format = ['date', 'timestamp', 'datetime'].includes(filter.type) ? date : (v: unknown) => String(v ?? '…');
    label = `${format(value.from)} – ${format(value.to)}`;
  } else if (value === null || value === undefined || value === '') {
    label = t('aggrid.filterTag.empty', { defaultValue: 'Empty' });
  } else if (typeof value === 'object') {
    label = Array.isArray(value) ? value.map(String).join(', ') : t('filter.workspace.custom', { defaultValue: 'Custom' });
  } else {
    const mapped = items.find(item => String(item.sourceValue) === String(value) || item.sourceValues?.map(String).includes(String(value)));
    label = mapped
      ? referenceFilterLabel(mapped, t)
      : typeof value === 'boolean'
        ? value
          ? t('props.common.yes', { defaultValue: 'Yes' })
          : t('props.common.no', { defaultValue: 'No' })
        : String(value);
    const operators: Record<string, string> = {
      contains: t('aggrid.filterTag.contains', { defaultValue: 'contains' }),
      not_contains: t('aggrid.filterTag.notContains', { defaultValue: 'does not contain' }),
      notEqual: '≠',
      not_equals: '≠',
      greaterThan: '>',
      greater_than: '>',
      lessThan: '<',
      less_than: '<',
      startsWith: t('aggrid.filterTag.startsWith', { defaultValue: 'starts with' }),
      starts_with: t('aggrid.filterTag.startsWith', { defaultValue: 'starts with' })
    };
    const op = operators[filter.filterType || filter.operator || ''];
    if (op) label = `${op} ${label}`;
  }
  return (
    <span id={id} className="apb-workspace-filter-value">
      {label}
    </span>
  );
}

export function WorkspaceFilterBar(props: Props) {
  const valueId = useId();
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [manageViews, setManageViews] = useState(false);
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [viewName, setViewName] = useState('');
  const dark = useDarkMode();
  const limit = Math.max(1, Math.min(24, Number(props.visibleFilterCount) || 6));
  const visible = expanded ? props.activeFilters : props.activeFilters.slice(0, limit);
  const mandatory = requiredFilterTemplates(props.standardFilters, props.enforceRequired);
  const missing = mandatory.filter(f => !props.activeFilters.some(active => active.column === f.column));
  const requiredMissing = props.requiredMode === 'any' ? missing.length === mandatory.length && missing.length > 0 : missing.length > 0;
  const tabs = props.systemFilterTabs || [];
  const createView = !!props.onCreateTab && (props.isDefaultTab?.(props.activeTabId || 'default') ?? (!props.activeTabId || props.activeTabId === 'default'));
  const duplicateName = tabs.some(tab => tab.name.trim().toLocaleLowerCase() === viewName.trim().toLocaleLowerCase());
  return (
    <section className="apb-workspace-filters" aria-label={t('filter.workspace.title', { defaultValue: 'Table filters' })}>
      <div className="apb-workspace-filter-toolbar">
        <strong className="apb-workspace-filter-title">
          <Filter size={14} aria-hidden="true" />
          {t('filter.workspace.filters', { defaultValue: 'Filters' })}
          <span>{props.activeFilters.length}</span>
        </strong>
        {tabs.length > 0 && (
          <label className="apb-workspace-filter-view">
            <span className="sr-only">{t('filter.workspace.view', { defaultValue: 'Saved view' })}</span>
            <BookmarkPlus size={14} aria-hidden="true" />
            <select value={props.activeTabId || tabs[0]?.id} onChange={e => props.onTabChange?.(e.target.value)} disabled={props.loadingFilterSets}>
              {tabs.map(tab => (
                <option key={tab.id} value={tab.id}>
                  {tab.name}
                </option>
              ))}
            </select>
            {props.hasUnsavedChanges && (
              <span className="apb-workspace-filter-edited" title={t('filter.workspace.changed', { defaultValue: 'Unsaved changes' })}>
                •
              </span>
            )}
          </label>
        )}
        {props.activeFilters.length > 0 && (
          <div className="apb-workspace-filter-chips" aria-label={t('filter.workspace.active', { defaultValue: 'Active filters' })}>
            {visible.map((filter, index) => {
              const label = props.columnDisplay(filter.column);
              const descriptionId = `${valueId}-${index}`;
              return (
                <div className="apb-workspace-filter-chip" key={`${filter.source}:${filter.column}`}>
                  <button
                    type="button"
                    className="apb-workspace-filter-edit"
                    onClick={() => props.onEditFilter(filter.column)}
                    aria-label={t('filter.workspace.edit', { defaultValue: 'Edit filter' }) + ': ' + label}
                    aria-describedby={descriptionId}
                  >
                    <span className="apb-workspace-filter-label">{label}</span>
                    <FilterValue id={descriptionId} filter={filter} mappingListId={props.columnConfigs?.[filter.column]?.mappingListId} />
                    <ChevronDown size={12} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="apb-workspace-filter-remove"
                    onClick={() => props.onRemoveFilter(filter.column)}
                    aria-label={t('filter.workspace.remove', { defaultValue: 'Remove filter' }) + ': ' + label}
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                </div>
              );
            })}
            {props.activeFilters.length > limit && (
              <button type="button" className="apb-workspace-filter-text" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
                {expanded
                  ? t('filter.workspace.less', { defaultValue: 'Show fewer' })
                  : `${t('filter.workspace.showAll', { defaultValue: 'Show all' })} (${props.activeFilters.length})`}
              </button>
            )}
          </div>
        )}
        <div className="apb-workspace-filter-actions">
          {props.activeFilters.length > 0 && (
            <button type="button" className="apb-workspace-filter-text" onClick={props.onResetFilters || props.onClearAll}>
              <RotateCcw size={13} aria-hidden="true" />
              {t('filter.workspace.reset', { defaultValue: 'Reset' })}
            </button>
          )}
          {(props.onSaveCurrentFilters || props.onSaveFilterSet || props.onCreateTab) && (
            <button
              type="button"
              onClick={() => {
                if (createView) {
                  setViewName('');
                  setSaveAsOpen(true);
                } else (props.onSaveCurrentFilters || props.onSaveFilterSet)?.();
              }}
            >
              <Save size={13} aria-hidden="true" />
              {t('filter.workspace.save', { defaultValue: 'Save view' })}
            </button>
          )}
          {(tabs.length > 0 || props.onManageFilterSets) && (
            <button
              type="button"
              aria-label={t('filter.workspace.manage', { defaultValue: 'Manage views' })}
              aria-expanded={manageViews}
              onClick={() => {
                if (tabs.length) setManageViews(v => !v);
                else props.onManageFilterSets?.();
              }}
            >
              <Settings size={14} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            ref={props.addButtonRef}
            className="apb-workspace-filter-add"
            data-testid="filter-add-toggle"
            aria-haspopup="dialog"
            aria-label={t('filter.workspace.add', { defaultValue: 'Add filter' })}
            aria-controls={props.pickerOpen ? props.pickerId : undefined}
            aria-expanded={props.pickerOpen}
            onClick={props.onTogglePicker}
          >
            <Plus size={14} aria-hidden="true" />
            {t('filter.workspace.add', { defaultValue: 'Add filter' })}
          </button>
          {props.onLoadData && (
            <button
              type="button"
              className="apb-workspace-filter-apply"
              style={surfaceStyle(cssColor('--apb-primary', '#315fa6'), dark)}
              onClick={props.onLoadData}
              disabled={requiredMissing}
            >
              <Search size={13} aria-hidden="true" />
              {t('filter.workspace.apply', { defaultValue: 'Apply' })}
            </button>
          )}
        </div>
      </div>
      {manageViews && (
        <div className="apb-workspace-filter-manage">
          <SystemFilterTabs
            componentId=""
            tabs={tabs}
            activeTabId={props.activeTabId || ''}
            onTabChange={props.onTabChange || (() => {})}
            onCreateTab={props.onCreateTab || (() => {})}
            onRenameTab={props.onRenameTab || (() => {})}
            onDeleteTab={props.onDeleteTab || (() => {})}
            onSaveCurrentFilters={props.onSaveCurrentFilters || (() => {})}
            onColumnSettings={props.onColumnSettings}
            isDefaultTab={props.isDefaultTab || (() => false)}
            hasUnsavedChanges={props.hasUnsavedChanges}
          />
        </div>
      )}
      {requiredMissing && (
        <div className="apb-workspace-filter-required" role="status">
          {t('filter.workspace.required', { defaultValue: 'Complete required filters' })}: {missing.map(f => props.columnDisplay(f.column)).join(', ')}
        </div>
      )}
      {props.picker}
      <Dialog
        open={saveAsOpen}
        onClose={() => setSaveAsOpen(false)}
        title={t('filter.workspace.save', { defaultValue: 'Save view' })}
        description={undefined}
        footer={undefined}
        width="28rem"
      >
        <form
          className="p-5 space-y-4"
          onSubmit={event => {
            event.preventDefault();
            if (!viewName.trim() || duplicateName || !props.onCreateTab) return;
            props.onCreateTab(viewName.trim(), false);
            setSaveAsOpen(false);
          }}
        >
          <label className="block text-sm">
            {t('filter.workspace.name', { defaultValue: 'View name' })}
            <input autoFocus className="input mt-1 w-full" maxLength={120} value={viewName} onChange={event => setViewName(event.target.value)} />
          </label>
          {duplicateName && (
            <p role="alert" className="text-sm">
              {t('filter.workspace.duplicateName', { defaultValue: 'A view with this name already exists.' })}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setSaveAsOpen(false)}>
              {t('filter.workspace.cancel', { defaultValue: 'Cancel' })}
            </button>
            <button type="submit" className="btn-primary" disabled={!viewName.trim() || duplicateName}>
              {t('filter.workspace.save', { defaultValue: 'Save view' })}
            </button>
          </div>
        </form>
      </Dialog>
    </section>
  );
}
