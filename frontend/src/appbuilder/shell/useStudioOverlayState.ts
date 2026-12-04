import { useState } from 'react';
import type { StudioContextMenuState } from '../components/panels/StudioContextMenu';

/** Which studio overlays are open: focus editor, quick insert, shortcuts, generator, page check, history, context menu. */
export const useStudioOverlayState = () => {
  const [focusWidgetOpen, setFocusWidgetOpen] = useState(false);
  const [quickInsertOpen, setQuickInsertOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [generateOpen, setGenerateOpen] = useState(false);
  // "Check page" checks what is on screen right now, including unsaved changes.
  const [checkOpen, setCheckOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [contextMenu, setContextMenu] = useState<StudioContextMenuState | null>(null);
  // The lineage node to focus when the lineage graph opens from a selection.
  const [lineageFocusId, setLineageFocusId] = useState<string | null>(null);

  return {
    focusWidgetOpen, setFocusWidgetOpen,
    quickInsertOpen, setQuickInsertOpen,
    shortcutsOpen, setShortcutsOpen,
    generateOpen, setGenerateOpen,
    checkOpen, setCheckOpen,
    historyOpen, setHistoryOpen,
    contextMenu, setContextMenu,
    lineageFocusId, setLineageFocusId,
  };
};

export type StudioOverlayState = ReturnType<typeof useStudioOverlayState>;
