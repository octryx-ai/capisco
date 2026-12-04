import { useEffect } from 'react';
import { useAppBuilderStore } from '../store';
import type { Container, ContainerComponent } from '../types';
import type { SelectedComponentEntry } from './selectedComponents';
import type { StudioOverlayState } from './useStudioOverlayState';

interface StudioShortcutOptions {
  mode: string;
  setMode: (mode: any) => void;
  selectedComponent: SelectedComponentEntry | null;
  selectedContainer: Container | null;
  clipboardWidget: ContainerComponent | null;
  overlays: StudioOverlayState;
  showSaveDialog: boolean;
  handleSave: () => void;
  handleDuplicateSelected: () => void;
  handleCopySelectedWidget: () => void;
  handlePasteWidget: () => void;
  handleDeleteSelected: () => void;
  handleMoveSelected: (delta: -1 | 1) => void;
  clearSelection: () => void;
}

/** Ctrl/Cmd+Z undoes, Ctrl/Cmd+Y or Ctrl/Cmd+Shift+Z redoes in edit mode; inside fields the browser's own undo applies. */
const useUndoRedoKeys = () => {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      const state = useAppBuilderStore.getState();
      if (state.mode !== 'edit') return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        if (state.history.past.length > 0) state.undo();
      } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
        event.preventDefault();
        if (state.history.future.length > 0) state.redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
};

/** The studio's keyboard shortcuts: save, quick insert, preview toggle, focus editor and selection editing. */
export const useStudioShortcuts = (o: StudioShortcutOptions) => {
  useUndoRedoKeys();
  const {
    mode, setMode, selectedComponent, selectedContainer, clipboardWidget, showSaveDialog,
    handleDuplicateSelected, handleCopySelectedWidget, handlePasteWidget, handleDeleteSelected, handleMoveSelected, clearSelection,
  } = o;
  const { focusWidgetOpen, quickInsertOpen, shortcutsOpen, generateOpen, setFocusWidgetOpen, setQuickInsertOpen, setShortcutsOpen } = o.overlays;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = /^(input|textarea|select)$/i.test(target?.tagName || '') || Boolean(target?.isContentEditable);
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      // Cmd/Ctrl+S saves even while focused inside inspector inputs.
      if (mod && key === 's' && mode !== 'preview') {
        event.preventDefault();
        o.handleSave();
        return;
      }
      if (mod && event.shiftKey && key === 'p') {
        event.preventDefault();
        setQuickInsertOpen((open) => !open);
        return;
      }
      if (typing) return;

      const visualEditable = mode === 'edit' || mode === 'split';
      const noOverlay = !focusWidgetOpen && !quickInsertOpen && !shortcutsOpen && !generateOpen;
      if (event.key === '/' && !mod && visualEditable) {
        event.preventDefault();
        setQuickInsertOpen(true);
      } else if (event.key === '?' && !mod) {
        event.preventDefault();
        setShortcutsOpen((open) => !open);
      } else if (key === 'p' && !mod && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        setMode(mode === 'preview' ? 'edit' : 'preview');
      } else if (event.shiftKey && key === 'f' && visualEditable && selectedComponent) {
        event.preventDefault();
        setFocusWidgetOpen((open) => !open);
      } else if (mod && key === 'd' && visualEditable && (selectedComponent || selectedContainer)) {
        event.preventDefault();
        handleDuplicateSelected();
      } else if (mod && key === 'c' && visualEditable && selectedComponent && !window.getSelection()?.toString()) {
        event.preventDefault();
        handleCopySelectedWidget();
      } else if (mod && key === 'v' && visualEditable && clipboardWidget) {
        event.preventDefault();
        handlePasteWidget();
      } else if ((event.key === 'Delete' || event.key === 'Backspace') && !mod && visualEditable && noOverlay && (selectedComponent || selectedContainer)) {
        event.preventDefault();
        handleDeleteSelected();
      } else if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown') && visualEditable) {
        event.preventDefault();
        handleMoveSelected(event.key === 'ArrowUp' ? -1 : 1);
      } else if (event.key === 'Escape' && visualEditable && noOverlay && !showSaveDialog) {
        clearSelection();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    mode,
    selectedComponent,
    selectedContainer,
    clipboardWidget,
    focusWidgetOpen,
    quickInsertOpen,
    shortcutsOpen,
    generateOpen,
    showSaveDialog,
    handleDuplicateSelected,
    handleCopySelectedWidget,
    handlePasteWidget,
    handleDeleteSelected,
    handleMoveSelected,
    clearSelection,
    setMode
  ]);
};
