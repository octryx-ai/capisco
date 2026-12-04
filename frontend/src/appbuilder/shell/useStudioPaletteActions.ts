import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { StudioPaletteAction } from '../components/panels/StudioCommandPalette';
import type { BottomDockTab } from '../components/panels/BottomDock';
import type { SelectedComponentEntry } from './selectedComponents';
import type { StudioOverlayState } from './useStudioOverlayState';

interface PaletteActionOptions {
  mode: string;
  setMode: (mode: any) => void;
  pageId?: string;
  selectedComponent: SelectedComponentEntry | null;
  overlays: StudioOverlayState;
  openBottomDock: (tab: BottomDockTab) => void;
  save: () => void;
}

/** The commands offered by the studio command palette next to widgets and blueprints. */
export const useStudioPaletteActions = ({
  mode, setMode, pageId, selectedComponent, overlays, openBottomDock, save,
}: PaletteActionOptions) => {
  const { t } = useTranslation();
  const { setGenerateOpen, setFocusWidgetOpen, setCheckOpen, setShortcutsOpen } = overlays;
  return useMemo<StudioPaletteAction[]>(() => [
    {
      id: 'describe-dashboard',
      label: t('generate.quickInsert', { defaultValue: 'Describe a dashboard…' }),
      hint: t('generate.quickInsertHint', { defaultValue: 'Propose widgets and layout from a text description' }),
      onRun: () => setGenerateOpen(true)
    },
    {
      id: 'toggle-preview',
      label: mode === 'preview'
        ? t('studio.cmd.toEdit', { defaultValue: 'Switch to edit mode' })
        : t('studio.cmd.toPreview', { defaultValue: 'Switch to live preview' }),
      hint: t('studio.cmd.toPreviewHint', { defaultValue: 'Test bindings, filters and interactions' }),
      shortcut: 'P',
      onRun: () => setMode(mode === 'preview' ? 'edit' : 'preview')
    },
    {
      id: 'open-code',
      label: t('studio.cmd.openCode', { defaultValue: 'Open the layout code (JSON / YAML)' }),
      hint: t('studio.cmd.openCodeHint', { defaultValue: 'Edit, validate and apply the raw layout' }),
      onRun: () => setMode('code')
    },
    ...(selectedComponent ? [{
      id: 'open-focus',
      label: t('studio.cmd.openFocus', { defaultValue: 'Open focus editor for {{type}}', type: selectedComponent.component.type }),
      hint: t('studio.cmd.openFocusHint', { defaultValue: 'Full-screen editor with live bindings' }),
      shortcut: '⇧F',
      onRun: () => setFocusWidgetOpen(true)
    }] : []),
    {
      id: 'open-live-state',
      label: t('studio.cmd.liveState', { defaultValue: 'Open live state' }),
      hint: t('studio.cmd.liveStateHint', { defaultValue: 'Inspect page parameters, filters, selection and query metrics' }),
      onRun: () => openBottomDock('state')
    },
    {
      id: 'save-draft',
      label: t('studio.cmd.save', { defaultValue: 'Save draft' }),
      hint: t('studio.cmd.saveHint', { defaultValue: 'Store the current changes as a new draft revision' }),
      shortcut: '⌘S',
      onRun: () => save()
    },
    ...(pageId ? [{
      id: 'check-page',
      label: t('studio.cmd.checkPage', { defaultValue: 'Check all page queries' }),
      hint: t('studio.cmd.checkPageHint', { defaultValue: 'Verify that every configured dataset and query runs' }),
      onRun: () => setCheckOpen(true)
    }] : []),
    {
      id: 'shortcuts',
      label: t('studio.cmd.shortcuts', { defaultValue: 'Show keyboard shortcuts' }),
      shortcut: '?',
      onRun: () => setShortcutsOpen(true)
    }
  ], [mode, selectedComponent, pageId, setMode, t]);
};
