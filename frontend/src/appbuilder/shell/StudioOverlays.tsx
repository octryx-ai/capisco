import React from 'react';
import { useTranslation } from 'react-i18next';
import { useAppBuilderStore } from '../store';
import { AVAILABLE_LAYOUTS } from '../constants';
import { showNotification } from '../utils';
import { WidgetFocusModal } from '../components/panels/WidgetFocusModal';
import { StudioCommandPalette, StudioPaletteAction } from '../components/panels/StudioCommandPalette';
import { ShortcutsModal } from '../components/panels/ShortcutsModal';
import { StudioContextMenu } from '../components/panels/StudioContextMenu';
import { GenerateDashboardModal } from '../components/panels/GenerateDashboardModal';
import { ChartDrillHost } from '../components/chartbuilder/ChartDrillHost';
import { WidgetEditorHost } from '../components/widgeteditor/WidgetEditorHost';
import { CrossFilterHost } from '../crossfilter/CrossFilterHost';
import { TileActionsHost } from '../components/tiles/TileActionsHost';
import { StartersHost } from '../starters/StartersHost';
import { PageIdentityContext } from '../hooks/PageIdentityContext';
import type { SectionBlueprint } from '../constants/starterBlueprints';
import type { ComponentType, Container, ContainerComponent } from '../types';
import type { SelectedComponentEntry } from './selectedComponents';
import type { JsonDiffLine } from './jsonLineDiff';
import { applyLayoutDocument } from './applyLayoutDocument';
import { JsonDiffDialog } from './JsonDiffDialog';
import type { StudioOverlayState } from './useStudioOverlayState';

interface StudioOverlaysProps {
  overlays: StudioOverlayState;
  pageId?: string;
  pageIdentity: number | null;
  mode: string;
  setMode: (mode: any) => void;
  selectedComponent: SelectedComponentEntry | null;
  selectedContainer: Container | null;
  onUpdateContainer: (containerId: string, updates: Partial<Container>) => void;
  onUpdateComponent: (componentId: string, containerId: string, updates: Partial<ContainerComponent>) => void;
  availableComponents: ComponentType[];
  paletteActions: StudioPaletteAction[];
  onInsertWidget: (componentDef: ComponentType) => void;
  onInsertBlueprint: (blueprint: SectionBlueprint) => void;
  currentLayoutSnapshot: string;
  onEnterSplit: () => void;
  selection: {
    clipboardWidget: ContainerComponent | null;
    handleDuplicateSelected: () => void;
    handleCopySelectedWidget: () => void;
    handlePasteWidget: () => void;
    handleMoveSelected: (delta: -1 | 1) => void;
    handleDeleteSelected: () => void;
  };
  jsonDiff: JsonDiffLine[] | null;
  onCloseJsonDiff: () => void;
}

const parseLayout = (json: string) => {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
};

/** The studio's modals, menus and hosts rendered above the workspace. */
export const StudioOverlays: React.FC<StudioOverlaysProps> = (p) => {
  const { t } = useTranslation();
  const datasets = useAppBuilderStore((state) => state.datasets);
  const dataSources = useAppBuilderStore((state) => state.dataSources);
  const { selectedComponent, selectedContainer, selection, overlays: o } = p;

  return (
    <>
      {o.focusWidgetOpen && selectedComponent && selectedContainer && (
        <WidgetFocusModal
          container={selectedContainer}
          component={selectedComponent.component}
          layouts={AVAILABLE_LAYOUTS}
          datasets={datasets}
          dataSources={dataSources}
          onUpdateContainer={p.onUpdateContainer}
          onUpdateComponent={p.onUpdateComponent}
          onClose={() => o.setFocusWidgetOpen(false)}
        />
      )}

      <StudioCommandPalette
        open={o.quickInsertOpen}
        onClose={() => o.setQuickInsertOpen(false)}
        components={p.availableComponents}
        actions={p.paletteActions}
        onInsertWidget={p.onInsertWidget}
        onInsertBlueprint={p.onInsertBlueprint}
      />

      <ShortcutsModal
        open={o.shortcutsOpen}
        onClose={() => o.setShortcutsOpen(false)}
      />

      <GenerateDashboardModal
        open={o.generateOpen}
        pageId={p.pageId && Number.isFinite(Number(p.pageId)) ? Number(p.pageId) : undefined}
        containerId={selectedContainer?.id}
        currentLayout={parseLayout(p.currentLayoutSnapshot)}
        onClose={() => o.setGenerateOpen(false)}
        onAccepted={async ({ layout }) => {
          applyLayoutDocument(layout, { runQueries: true });
          showNotification(
            t('generate.applied', { defaultValue: 'Dashboard proposal applied as a new draft revision.' }),
            'success'
          );
        }}
      />

      <StudioContextMenu
        menu={o.contextMenu}
        hasClipboard={Boolean(selection.clipboardWidget)}
        onClose={() => o.setContextMenu(null)}
        onFocusWidget={selectedComponent ? () => o.setFocusWidgetOpen(true) : undefined}
        onInspectLineage={() => {
          o.setLineageFocusId(selectedComponent ? `widget:${selectedComponent.component.id}` : null);
          p.setMode('lineage');
        }}
        onJumpToSplitCode={p.onEnterSplit}
        onDuplicate={selection.handleDuplicateSelected}
        onCopyWidget={selectedComponent ? selection.handleCopySelectedWidget : undefined}
        onPasteWidget={selection.clipboardWidget ? selection.handlePasteWidget : undefined}
        onMove={selection.handleMoveSelected}
        onCopyId={() => {
          const id = o.contextMenu?.targetId;
          if (id && navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(id).catch(() => {});
            showNotification(`Copied ID: #${id}`, 'info');
          }
        }}
        onDelete={selection.handleDeleteSelected}
      />

      {p.mode === 'preview' && (
        <div className="ab-preview-pill">
          <span className="ab-preview-dot" aria-hidden="true" />
          <span>{t('editor.previewMode', { defaultValue: 'Preview mode — components are interactive' })}</span>
        </div>
      )}

      {p.jsonDiff && <JsonDiffDialog lines={p.jsonDiff} onClose={p.onCloseJsonDiff} />}
      <ChartDrillHost />
      <CrossFilterHost />
      {p.mode === 'edit' && <WidgetEditorHost />}
      <PageIdentityContext.Provider value={p.pageIdentity}>
        <TileActionsHost pageId={p.pageId} />
        <StartersHost pageId={p.pageId} />
      </PageIdentityContext.Provider>
    </>
  );
};
