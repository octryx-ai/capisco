import { TableActionPanel } from './TableActionPanel';
import { TableFilterError } from './TableFilterError';
import { TableToolbar } from './TableToolbar';
import { useTableState } from './useTableState';
import { TABLE_CELL_RENDERERS } from './renderers';
import { useTableInteractions } from './useTableInteractions';
import { TableFilterControls } from './TableFilterControls';
import { TableFilterDialogs } from './TableFilterDialogs';
import { TableColumnChooser } from './TableColumnChooser';
import { TableGridViewport } from './TableGridViewport';
import React from 'react';
import { ComponentRenderProps } from '../../registry';
import { ModuleRegistry, AllCommunityModule } from 'ag-grid-community';

// Register all AG Grid Community modules (includes all filters and features)
ModuleRegistry.registerModules([AllCommunityModule]);

declare global {
  interface Window {
    agGridGlobal?: {
      api: any;
    };
    capiscoSelectedRow?: any;
  }
}

import { WorkflowResultDialog } from './WorkflowResultDialog';
import { ManagedResponseDialog } from './ManagedResponseDialog';

export const TableComponent: React.FC<ComponentRenderProps> = ({
  component,
  editMode,
  pageId,
  onCopyComponent,
  onDeleteComponent,
  onOpenSettings,
  containerId
}) => {
  const state = useTableState({ component, editMode, pageId, onCopyComponent, onDeleteComponent, onOpenSettings, containerId });
  const interactions = useTableInteractions({ component, editMode, pageId, onCopyComponent, onDeleteComponent, onOpenSettings, containerId }, state);
  const {
    t,
    rowData,
    columnDefs,
    pageQuery,
    loading,
    loadingRef,
    error,
    gridRef,
    gridLocale,
    loadState,
    visibleRows,
    browserFilterActive,
    setFilterResetRevision,
    activeFilters,
    setEditingFilterSet,
    columns,
    columnDataTypes,
    getColumnConfigs,
    getStandardFilters,
    setRuntimeFilterValues,
    setActiveFilters,
    loadingFilterSets,
    setRuntimeFilterOps,
    editingSystemFilter,
    setEditingSystemFilter,
    effectiveFilterConfigs,
    setShowFilterManager,
    errorFilterSets,
    setShowSaveFilterDialog,
    savedFilterSets,
    baseApplySavedFilter,
    showSaveFilterDialog,
    baseSaveLocalFilterSet,
    showFilterManager,
    baseUpdateSavedFilterSets,
    editingFilterSet,
    systemFilterTabs,
    activeTabId,
    hasUnsavedChanges,
    showColumnSettingsDialog,
    setShowColumnSettingsDialog,
    columnSearchTerm,
    setColumnSearchTerm,
    columnViewName,
    setColumnViewName,
    columnFilterMode,
    setColumnFilterMode,
    dialogOrder,
    dialogVisibility,
    isDefaultTab,
    handleUpdateSingleFilterSet,
    serverState,
    serverMode,
    serverPage,
    serverPageSize,
    setServerPage,
    serverTotal,
    alwaysPassFilter,
    defaultColumnDefinition,
    loadData,
    gridContext,
    markLayoutDirty,
    chooserIds,
    handleTabChange,
    handleCreateTab,
    handleRenameTab,
    handleDeleteTab,
    handleSaveCurrentFilters,
    serverCount,
    nextLoadStep,
    loadMore,
    serverPossible,
    showAll
  } = state;
  const {
    gridWrapperRef,
    onGridReady,
    onFilterChanged,
    onSortChanged,
    handleRemoveFilter,
    handleEditFilter,
    handleClearAllFilters,
    gridTheme,
    exportToCsv,
    maxHeight,
    adaptiveHeight,
    pageSizes,
    openColumnMenuFor,
    menuAnchorRef,
    handleColumnSettings,
    commitDialogState,
    handleSaveDialogSettings,
    handleEditFilters,
    selectedRows,
    selectedRowData,
    flowGridHeight,
    viewportGridHeight,
    gridColumnDefs,
    keepPageSelection,
    restoreSelectionParam,
    onRowClicked,
    onCellClickedSelect,
    onRowSelected,
    getActionButtons,
    handleActionClick,
    pendingApprovals,
    responseDialog,
    setResponseDialog,
    workflowResult,
    setWorkflowResult,
    compactFilters,
    FilterPanel
  } = interactions;
  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column' }}>
      <TableToolbar
        component={component}
        t={t}
        serverCount={serverCount}
        loadState={loadState}
        serverState={serverState}
        columnDefs={columnDefs}
        loading={loading}
        error={error}
        loadData={loadData}
        exportToCsv={exportToCsv}
        editMode={editMode}
        chooserIds={chooserIds}
        handleColumnSettings={handleColumnSettings}
        onCopyComponent={onCopyComponent}
        onDeleteComponent={onDeleteComponent}
        onOpenSettings={onOpenSettings}
        serverPage={serverPage}
        serverPageSize={serverPageSize}
        serverTotal={serverTotal}
        rowData={rowData}
        setServerPage={setServerPage}
        containerId={containerId}
        visibleRows={visibleRows}
        browserFilterActive={browserFilterActive}
        nextLoadStep={nextLoadStep}
        loadMore={loadMore}
        serverPossible={serverPossible}
        showAll={showAll}
        serverMode={serverMode}
        selectedRowData={selectedRowData}
      />

      <TableActionPanel
        component={component}
        getActionButtons={getActionButtons}
        selectedRows={selectedRows}
        handleActionClick={handleActionClick}
        pendingApprovals={pendingApprovals}
        t={t}
      />

      <TableFilterError errorFilterSets={errorFilterSets} t={t} />

      {/* Filter bar with saved filter functionality.
          Matches viewer presentation (WYSIWYG): stays hidden unless explicitly enabled
          (properties.showFilterPanel = 'true') or hosted by an external TableFilterSlot. */}
      <TableFilterControls
        component={component}
        editMode={editMode}
        FilterPanel={FilterPanel}
        compactFilters={compactFilters}
        t={t}
        activeFilters={activeFilters}
        getStandardFilters={getStandardFilters}
        getColumnConfigs={getColumnConfigs}
        setRuntimeFilterValues={setRuntimeFilterValues}
        setRuntimeFilterOps={setRuntimeFilterOps}
        handleTabChange={handleTabChange}
        activeTabId={activeTabId}
        setFilterResetRevision={setFilterResetRevision}
        handleRemoveFilter={handleRemoveFilter}
        handleEditFilter={handleEditFilter}
        handleClearAllFilters={handleClearAllFilters}
        columns={columns}
        loadingRef={loadingRef}
        loadData={loadData}
        columnDataTypes={columnDataTypes}
        effectiveFilterConfigs={effectiveFilterConfigs}
        setShowSaveFilterDialog={setShowSaveFilterDialog}
        setShowFilterManager={setShowFilterManager}
        savedFilterSets={savedFilterSets}
        baseApplySavedFilter={baseApplySavedFilter}
        openColumnMenuFor={openColumnMenuFor}
        systemFilterTabs={systemFilterTabs}
        handleCreateTab={handleCreateTab}
        handleRenameTab={handleRenameTab}
        handleDeleteTab={handleDeleteTab}
        handleSaveCurrentFilters={handleSaveCurrentFilters}
        isDefaultTab={isDefaultTab}
        hasUnsavedChanges={hasUnsavedChanges}
        loadingFilterSets={loadingFilterSets}
      />

      <TableFilterDialogs
        showSaveFilterDialog={showSaveFilterDialog}
        activeFilters={activeFilters}
        baseSaveLocalFilterSet={baseSaveLocalFilterSet}
        setShowSaveFilterDialog={setShowSaveFilterDialog}
        editingSystemFilter={editingSystemFilter}
        effectiveFilterConfigs={effectiveFilterConfigs}
        getColumnConfigs={getColumnConfigs}
        setActiveFilters={setActiveFilters}
        setEditingSystemFilter={setEditingSystemFilter}
        showFilterManager={showFilterManager}
        savedFilterSets={savedFilterSets}
        component={component}
        columns={columns}
        columnDataTypes={columnDataTypes}
        setShowFilterManager={setShowFilterManager}
        baseUpdateSavedFilterSets={baseUpdateSavedFilterSets}
        handleEditFilters={handleEditFilters}
        editingFilterSet={editingFilterSet}
        handleUpdateSingleFilterSet={handleUpdateSingleFilterSet}
        setEditingFilterSet={setEditingFilterSet}
      />

      {/* Show workflow result dialog */}
      {responseDialog && (
        <ManagedResponseDialog
          title={responseDialog.title}
          fields={responseDialog.fields}
          result={responseDialog.result}
          onClose={() => setResponseDialog(null)}
        />
      )}

      {workflowResult && <WorkflowResultDialog result={workflowResult} onClose={() => setWorkflowResult(null)} />}

      <TableColumnChooser
        showColumnSettingsDialog={showColumnSettingsDialog}
        setShowColumnSettingsDialog={setShowColumnSettingsDialog}
        setColumnSearchTerm={setColumnSearchTerm}
        t={t}
        columnDefs={columnDefs}
        chooserIds={chooserIds}
        activeTabId={activeTabId}
        handleTabChange={handleTabChange}
        systemFilterTabs={systemFilterTabs}
        columnViewName={columnViewName}
        setColumnViewName={setColumnViewName}
        columnSearchTerm={columnSearchTerm}
        columnFilterMode={columnFilterMode}
        setColumnFilterMode={setColumnFilterMode}
        gridRef={gridRef}
        dialogOrder={dialogOrder}
        dialogVisibility={dialogVisibility}
        commitDialogState={commitDialogState}
        handleSaveDialogSettings={handleSaveDialogSettings}
      />

      <TableGridViewport
        gridWrapperRef={gridWrapperRef}
        flowGridHeight={flowGridHeight}
        component={component}
        viewportGridHeight={viewportGridHeight}
        adaptiveHeight={adaptiveHeight}
        maxHeight={maxHeight}
        rowData={rowData}
        menuAnchorRef={menuAnchorRef}
        gridLocale={gridLocale}
        gridTheme={gridTheme}
        loadState={loadState}
        loading={loading}
        pageQuery={pageQuery}
        error={error}
        activeFilters={activeFilters}
        handleClearAllFilters={handleClearAllFilters}
        gridRef={gridRef}
        gridComponents={TABLE_CELL_RENDERERS}
        gridContext={gridContext}
        gridColumnDefs={gridColumnDefs}
        defaultColumnDefinition={defaultColumnDefinition}
        alwaysPassFilter={alwaysPassFilter}
        onGridReady={onGridReady}
        keepPageSelection={keepPageSelection}
        restoreSelectionParam={restoreSelectionParam}
        onFilterChanged={onFilterChanged}
        onRowClicked={onRowClicked}
        onCellClickedSelect={onCellClickedSelect}
        onRowSelected={onRowSelected}
        serverState={serverState}
        pageSizes={pageSizes}
        markLayoutDirty={markLayoutDirty}
        onSortChanged={onSortChanged}
      />
    </div>
  );
};

export default TableComponent;
