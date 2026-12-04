import { formatFilterTagValue } from './filterbar/filterTagValue';
import { RequiredFilterTags } from './RequiredFilterTags';
import { AppliedSystemFilterTags } from './AppliedSystemFilterTags';
import { AppliedGridFilterTags } from './AppliedGridFilterTags';
import { SavedFilterPicker } from './SavedFilterPicker';

import React, { useState, useRef, useEffect, useCallback, useId } from 'react';
import { WorkspaceFilterBar } from './WorkspaceFilterBar';
import { WorkspaceFieldPicker } from './WorkspaceFieldPicker';
import { ViewportPopover } from '../../../components/common/ViewportPopover';
import { useTranslation } from 'react-i18next';
import { BookOpen, ChevronDown, Settings } from 'lucide-react';
import { SavedFilterSet, FilterTag, ColumnFilter } from '../shared/types';
import { resolveColumnDisplayName, requiredFilterTemplates } from '../shared/gridColumnDefinitions';
import { FilterTab } from '../../../types/UserSettings';
import { SystemFilterTabs } from './SystemFilterTabs';
import { useTenants } from '../../../utils/tenants';

import { FilterBarHeader } from './FilterBarHeader';
export interface FilterBarProps {
  presentation?: 'workspace';
  visibleFilterCount?: number;
  onResetFilters?: () => void;
  // Runtime/active filters (tags)
  activeFilters: FilterTag[];
  onRemoveFilter: (column: string) => void;
  onEditFilter: (column: string) => void;
  onClearAll: () => void;

  // Standard (registered) filter templates
  standardFilters?: ColumnFilter[];
  requiredMode?: 'all' | 'any';
  enforceRequired?: boolean;
  columnDataTypes?: Record<string, string>;
  columnConfigs?: Record<string, any>;
  columns?: string[];
  onOpenColumnFilter?: (column: string) => void;
  onLoadData?: () => void;

  // Saved sets
  onSaveFilterSet?: () => void;
  onManageFilterSets?: () => void;
  savedFilterSets?: SavedFilterSet[];
  onApplySavedFilter?: (filterId: string) => void;

  // System Filter Tabs
  systemFilterTabs?: FilterTab[];
  activeTabId?: string;
  onTabChange?: (tabId: string) => void;
  onCreateTab?: (name: string, shared?: boolean) => void;
  onRenameTab?: (tabId: string, name: string) => void;
  onDeleteTab?: (tabId: string) => void;
  onSaveCurrentFilters?: () => void;
  onColumnSettings?: () => void;
  isDefaultTab?: (tabId: string) => boolean;
  hasUnsavedChanges?: boolean;
  loadingFilterSets?: boolean;
}

export const FilterBar: React.FC<FilterBarProps> = props => {
  const {
    activeFilters,
    onRemoveFilter,
    onEditFilter,
    onClearAll,
    standardFilters = [],
    requiredMode = 'all',
    enforceRequired = true,
    columnDataTypes = {},
    columnConfigs = {},
    columns = [],
    onSaveFilterSet,
    onManageFilterSets,
    savedFilterSets = [],
    onApplySavedFilter,
    onOpenColumnFilter,
    onLoadData,
    // System Filter Tabs
    systemFilterTabs = [],
    activeTabId,
    onTabChange,
    onCreateTab,
    onRenameTab,
    onDeleteTab,
    onSaveCurrentFilters,
    onColumnSettings,
    isDefaultTab,
    hasUnsavedChanges = false,
    loadingFilterSets = false
  } = props;
  const { t, i18n } = useTranslation();
  const [showSavedFilters, setShowSavedFilters] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const addPopoverId = useId();
  const closeAddForm = useCallback(() => setShowAddForm(false), []);
  const [addCol, setAddCol] = useState('');
  const [showMandatoryMenu, setShowMandatoryMenu] = useState(false);
  const mandatoryMenuRef = useRef<HTMLDivElement>(null);

  // Close mandatory menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (mandatoryMenuRef.current && !mandatoryMenuRef.current.contains(event.target as Node)) {
        setShowMandatoryMenu(false);
      }
    };

    if (showMandatoryMenu) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }
  }, [showMandatoryMenu]);

  // Display name of a column in filter lists: filter alias or configured
  // title instead of the raw name (same resolution as chips and dialogs).
  const columnDisplay = (col: string): string => resolveColumnDisplayName(col, standardFilters, columnConfigs as any);

  const mandatoryFilters = requiredFilterTemplates(standardFilters, enforceRequired);
  const mandatoryColumns = new Set(mandatoryFilters.map(filter => filter.column));
  const activeColumns = new Set(activeFilters.map(filter => filter.column));
  const satisfiedFilters = mandatoryFilters.filter(filter => activeColumns.has(filter.column));
  const missingFilters = mandatoryFilters.filter(filter => !activeColumns.has(filter.column));
  const requiredMissing = requiredMode === 'any' ? missingFilters.length > 0 && missingFilters.length === mandatoryFilters.length : missingFilters.length > 0;

  /**
   * Does the column carry a tenant id? Then its value list comes from the tenant register - the same source
   * as the column's display and its default.
   */
  const needsTenants = Object.values((columnConfigs as any) || {}).some((c: any) => c?.useCustomRenderer === 'tenant');
  useTenants(needsTenants);

  const formatFilterValue = (filter: FilterTag) => formatFilterTagValue(filter, t, i18n?.resolvedLanguage || i18n?.language);

  const addFilterPopover = showAddForm ? (
    <ViewportPopover
      anchorRef={addButtonRef}
      onClose={closeAddForm}
      id={addPopoverId}
      label={t('filter.selectColumn', { defaultValue: 'Select column' })}
      testId="aggrid-add-filter-menu"
      width={props.presentation === 'workspace' ? 420 : undefined}
      height={props.presentation === 'workspace' ? 540 : undefined}
    >
      {props.presentation === 'workspace' ? (
        <WorkspaceFieldPicker
          columns={columns}
          columnConfigs={columnConfigs}
          columnDataTypes={columnDataTypes}
          standardFilters={standardFilters}
          enforceRequired={enforceRequired}
          activeFilters={activeFilters}
          columnDisplay={columnDisplay}
          onClose={closeAddForm}
          onSelect={column => {
            setShowAddForm(false);
            onOpenColumnFilter?.(column);
          }}
        />
      ) : (
        <>
          <div
            data-testid="filter-column-picker-header"
            style={{ flexShrink: 0, padding: 8, borderBottom: `1px solid var(--apb-border)`, fontSize: '12px', color: 'var(--apb-muted)' }}
          >
            {t('filter.selectColumn', { defaultValue: 'Select column' })}
          </div>
          <div style={{ padding: 8, flexShrink: 0 }}>
            <input
              type="text"
              data-testid="filter-column-picker-search"
              aria-label={t('filter.searchPlaceholder', { defaultValue: 'Search…' })}
              value={addCol}
              onChange={e => setAddCol(e.target.value)}
              placeholder={t('filter.searchPlaceholder', { defaultValue: 'Search…' })}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: 6,
                background: 'var(--apb-surface-sunken)',
                color: 'var(--apb-text)',
                border: '1px solid var(--apb-border)',
                borderRadius: 'var(--apb-radius-sm)'
              }}
            />
          </div>
          <div data-testid="filter-column-picker-list" style={{ flex: 1, minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain' }}>
            {/* Mandatory first (required templates) */}
            {mandatoryFilters.length > 0 && (
              <>
                <div
                  style={{
                    padding: '6px 8px',
                    fontSize: '11px',
                    color: 'var(--apb-muted)',
                    borderTop: `1px solid var(--apb-border)`,
                    borderBottom: `1px solid var(--apb-border)`
                  }}
                >
                  {t('filter.mandatoryFields', { defaultValue: 'MANDATORY FIELD(S)' })}
                </div>
                {mandatoryFilters
                  .filter(
                    f =>
                      !addCol || f.column.toLowerCase().includes(addCol.toLowerCase()) || columnDisplay(f.column).toLowerCase().includes(addCol.toLowerCase())
                  )
                  .map(f => (
                    <button
                      key={`mf-${f.column}`}
                      data-column-field={f.column}
                      aria-description={t('filter.columnMandatory', { defaultValue: '{{column}} (mandatory)', column: columnDisplay(f.column) })}
                      onClick={() => {
                        setShowAddForm(false);
                        onOpenColumnFilter && onOpenColumnFilter(f.column);
                      }}
                      style={{
                        display: 'block',
                        width: '100%',
                        overflowWrap: 'anywhere',
                        textAlign: 'left',
                        padding: '8px 10px',
                        background: 'color-mix(in srgb, var(--cs-ok) 10%, var(--apb-surface))',
                        border: 'none',
                        borderBottom: `1px solid var(--apb-border)`,
                        cursor: 'pointer',
                        fontSize: '14px',
                        // The green tone means "system filter". Surface and ink are
                        // mixed from --cs-ok with the theme's surface and heading, so
                        // the pair keeps its contrast in light and dark mode.
                        color: 'color-mix(in srgb, var(--cs-ok) 70%, var(--apb-heading))'
                      }}
                    >
                      {columnDisplay(f.column)}
                    </button>
                  ))}
              </>
            )}
            <div
              style={{
                padding: '6px 8px',
                fontSize: '11px',
                color: 'var(--apb-muted)',
                borderTop: `1px solid var(--apb-border)`,
                borderBottom: `1px solid var(--apb-border)`
              }}
            >
              {t('filter.optionalFields', { defaultValue: 'OPTIONAL FIELD(S)' })}
            </div>
            {(columns || [])
              .filter(c => !mandatoryColumns.has(c))
              .filter(c => !addCol || c.toLowerCase().includes(addCol.toLowerCase()) || columnDisplay(c).toLowerCase().includes(addCol.toLowerCase()))
              .map(c => (
                <button
                  key={`col-${c}`}
                  data-column-field={c}
                  onClick={() => {
                    setShowAddForm(false);
                    onOpenColumnFilter && onOpenColumnFilter(c);
                  }}
                  style={{
                    display: 'block',
                    width: '100%',
                    overflowWrap: 'anywhere',
                    textAlign: 'left',
                    padding: '8px 10px',
                    background: 'var(--apb-surface)',
                    color: 'var(--apb-text)',
                    border: 'none',
                    borderBottom: `1px solid var(--apb-border)`,
                    cursor: 'pointer',
                    fontSize: '14px'
                  }}
                >
                  {columnDisplay(c)}
                </button>
              ))}
          </div>
        </>
      )}
    </ViewportPopover>
  ) : null;

  if (props.presentation === 'workspace')
    return (
      <WorkspaceFilterBar
        {...props}
        columnDisplay={columnDisplay}
        addButtonRef={addButtonRef}
        picker={addFilterPopover}
        pickerId={addPopoverId}
        pickerOpen={showAddForm}
        onTogglePicker={() => setShowAddForm(v => !v)}
      />
    );

  return (
    <div
      style={{
        color: 'var(--apb-heading)',
        backgroundColor: 'var(--apb-surface-sunken)',
        border: '1px solid var(--apb-border)',
        borderRadius: 'var(--apb-radius-sm)',
        marginBottom: '8px'
      }}
    >
      {/* System Filter Tabs */}
      {!loadingFilterSets && systemFilterTabs && systemFilterTabs.length > 0 && onTabChange && (
        <div style={{ padding: '12px 16px', borderBottom: `1px solid var(--apb-border)` }}>
          <SystemFilterTabs
            componentId=""
            tabs={systemFilterTabs}
            activeTabId={activeTabId || ''}
            onTabChange={onTabChange}
            onCreateTab={onCreateTab || (() => {})}
            onRenameTab={onRenameTab || (() => {})}
            onDeleteTab={onDeleteTab || (() => {})}
            onSaveCurrentFilters={onSaveCurrentFilters || (() => {})}
            onColumnSettings={onColumnSettings}
            isDefaultTab={isDefaultTab || (() => false)}
            hasUnsavedChanges={hasUnsavedChanges}
          />
        </div>
      )}

      <FilterBarHeader
        t={t}
        mandatoryFilters={mandatoryFilters}
        requiredMode={requiredMode}
        requiredMissing={requiredMissing}
        onLoadData={onLoadData}
        showAddForm={showAddForm}
        setShowAddForm={setShowAddForm}
        addButtonRef={addButtonRef}
        addPopoverId={addPopoverId}
        addFilterPopover={addFilterPopover}
      />

      {/* User (active) filters section */}
      <div
        style={{
          padding: '8px 12px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          borderBottom: savedFilterSets.length > 0 ? '1px solid var(--apb-border)' : 'none'
        }}
      >
        <RequiredFilterTags
          requiredMissing={requiredMissing}
          satisfiedFilters={satisfiedFilters}
          t={t}
          columnDisplay={columnDisplay}
          requiredMode={requiredMode}
          missingFilters={missingFilters}
          onOpenColumnFilter={onOpenColumnFilter}
          mandatoryMenuRef={mandatoryMenuRef}
          setShowMandatoryMenu={setShowMandatoryMenu}
          showMandatoryMenu={showMandatoryMenu}
        />
        <AppliedSystemFilterTags
          activeFilters={activeFilters}
          t={t}
          standardFilters={standardFilters}
          columnConfigs={columnConfigs}
          columnDisplay={columnDisplay}
          formatFilterValue={formatFilterValue}
          onEditFilter={onEditFilter}
          onRemoveFilter={onRemoveFilter}
          onSaveFilterSet={onSaveFilterSet}
          systemFilterTabs={systemFilterTabs}
        />

        <AppliedGridFilterTags
          activeFilters={activeFilters}
          t={t}
          standardFilters={standardFilters}
          columnConfigs={columnConfigs}
          columnDisplay={columnDisplay}
          formatFilterValue={formatFilterValue}
          onRemoveFilter={onRemoveFilter}
        />
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '8px' }}>
          {/* Clear button for system filters */}
          {activeFilters.filter(f => f.source === 'system').length > 0 && (!systemFilterTabs || systemFilterTabs.length === 0) && (
            <button
              onClick={onClearAll}
              style={{
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                padding: '4px 8px',
                color: 'var(--apb-muted)',
                fontSize: '14px'
              }}
            >
              {t('filter.clearAllSystemFilters', { defaultValue: 'Clear all system filters' })}
            </button>
          )}

          {savedFilterSets.length > 0 && (
            <>
              <button
                onClick={() => setShowSavedFilters(!showSavedFilters)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  padding: '4px 8px',
                  color: 'var(--cs-accent)',
                  fontSize: '14px'
                }}
              >
                <BookOpen size={14} style={{ marginRight: '4px' }} />
                {t('filter.savedFilters', { defaultValue: 'Saved filters' })}
                <ChevronDown size={14} style={{ marginLeft: '4px', transform: showSavedFilters ? 'rotate(180deg)' : 'none' }} />
              </button>

              {onManageFilterSets && (
                <button
                  onClick={onManageFilterSets}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                    padding: '4px 8px',
                    color: 'var(--apb-muted)',
                    fontSize: '14px'
                  }}
                  title={t('filter.manageFilterSets', { defaultValue: 'Manage filter sets' })}
                >
                  <Settings size={14} />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <SavedFilterPicker savedFilterSets={savedFilterSets} showSavedFilters={showSavedFilters} t={t} onApplySavedFilter={onApplySavedFilter} />
    </div>
  );
};

export default FilterBar;
