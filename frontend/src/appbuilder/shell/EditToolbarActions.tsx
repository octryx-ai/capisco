import React from 'react';
import { useTranslation } from 'react-i18next';
import { Maximize2, PanelRight, Plus, Save, Sparkles, Stethoscope, Upload } from 'lucide-react';
import { useAppBuilderStore } from '../store';
import { requestAddTile } from '../components/tiles/tileEvents';
import { HistoryControls } from './HistoryControls';
import { EditorModeSwitch } from './EditorModeSwitch';
import { DebugConsoleButton } from './DebugConsoleButton';

export interface EditToolbarActionsProps {
  mode: string;
  setMode: (mode: any) => void;
  pageId?: string;
  historyOpen: boolean;
  setHistoryOpen: React.Dispatch<React.SetStateAction<boolean>>;
  hasSelectedComponent: boolean;
  focusWidgetOpen: boolean;
  onOpenFocus: () => void;
  onEnterSplit: () => void;
  onOpenLineage: () => void;
  consoleActive: boolean;
  debugErrorCount: number;
  onToggleConsole: () => void;
  generateOpen: boolean;
  onOpenGenerate: () => void;
  onOpenCheck: () => void;
  saveDisabled: boolean;
  canPublish: boolean;
  onSave: () => void;
  onPublish: () => void;
  editSwitch: React.ReactNode;
}

/** Right side of the toolbar while editing: history, add tile, modes, panels, page check, save and publish. */
export const EditToolbarActions: React.FC<EditToolbarActionsProps> = (p) => {
  const { t } = useTranslation();
  const selectedContainerId = useAppBuilderStore((state) => state.selectedContainerId);
  const showRightPanel = useAppBuilderStore((state) => state.showRightPanel);
  const toggleRightPanel = useAppBuilderStore((state) => state.toggleRightPanel);

  return (
    <>
      <HistoryControls historyOpen={p.historyOpen} setHistoryOpen={p.setHistoryOpen} />

      {/* "Add tile": the guided way to add content, next to the expert palette */}
      <button
        type="button"
        className="ab-btn"
        data-add-tile="toolbar"
        onClick={() => requestAddTile({ containerId: selectedContainerId || undefined })}
        title={t('tiles.add.hint', { defaultValue: 'Add a tile to the selected section' })}
      >
        <Plus size={13} />
        <span>{t('tiles.add.button', { defaultValue: 'Add tile' })}</span>
      </button>

      <EditorModeSwitch mode={p.mode} setMode={p.setMode} onEnterSplit={p.onEnterSplit} onOpenLineage={p.onOpenLineage} />

      <span className="ab-toolbar-sep" aria-hidden="true" />

      {p.hasSelectedComponent && (
        <button
          type="button"
          className="ab-btn"
          data-active={p.focusWidgetOpen || undefined}
          onClick={p.onOpenFocus}
          title={t('editor.openFocusEditor', { defaultValue: 'Focus Editor (Shift+F)' })}
        >
          <Maximize2 size={13} />
          <span className="apb-btn-label">{t('editor.focus', { defaultValue: 'Focus' })}</span>
        </button>
      )}

      <button
        type="button"
        className="ab-btn"
        data-active={showRightPanel || undefined}
        onClick={() => toggleRightPanel()}
        title={t('editor.toggleInspector', { defaultValue: 'Toggle Inspector' })}
      >
        <PanelRight size={14} />
        <span className="apb-btn-label">{t('editor.inspector', { defaultValue: 'Inspector' })}</span>
      </button>

      <DebugConsoleButton
        active={p.consoleActive}
        errorCount={p.debugErrorCount}
        onToggle={p.onToggleConsole}
        title={t('editor.debugConsoleFull', { defaultValue: 'Debug console (log, query metrics)' })}
      />

      <button
        type="button"
        className="ab-btn"
        data-active={p.generateOpen || undefined}
        onClick={p.onOpenGenerate}
        title={t('generate.quickInsert', { defaultValue: 'Describe a dashboard…' })}
      >
        <Sparkles size={13} />
        <span className="apb-btn-label">{t('generate.describeShort', { defaultValue: 'Describe' })}</span>
      </button>

      {p.pageId && (
        <button
          type="button"
          className="ab-btn"
          onClick={p.onOpenCheck}
          title={t('pageCheck.buttonTitle', {
            defaultValue: 'Run every query stored in this page and report which ones still work'
          })}
        >
          <Stethoscope size={14} />
          <span className="apb-btn-label">{t('pageCheck.button', { defaultValue: 'Check page' })}</span>
        </button>
      )}

      <span className="ab-toolbar-sep" aria-hidden="true" />

      <button
        type="button"
        className="ab-btn ab-btn-primary"
        onClick={p.onSave}
        disabled={p.saveDisabled}
      >
        <Save size={14} />
        <span>{t('editor.save', { defaultValue: 'Save' })}</span>
      </button>

      <button
        type="button"
        className="ab-btn ab-btn-publish"
        onClick={p.onPublish}
        disabled={p.saveDisabled || !p.canPublish}
        title={p.canPublish
          ? t('pageBar.publishHint', { defaultValue: 'Make it visible to everyone' })
          : t('pageBar.nothingToPublish', { defaultValue: 'Nothing new to publish' })}
      >
        <Upload size={14} />
        <span>{t('editor.publish', { defaultValue: 'Publish' })}</span>
      </button>

      {p.editSwitch}
    </>
  );
};
