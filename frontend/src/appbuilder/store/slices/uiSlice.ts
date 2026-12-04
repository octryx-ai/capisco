import { AppBuilderStateCreator, JsonDiffLine, SaveDialogState, UiSlice } from '../types';
import { clampPanelWidth, loadPanelWidth, savePanelWidth } from '../../components/props/panelWidth';

const DEFAULT_SAVE_DIALOG_STATE: SaveDialogState = {
  isOpen: false,
  author: '',
  comment: '',
};

export const createUiSlice: AppBuilderStateCreator<UiSlice> = (set) => ({
  mode: 'edit',
  showLeftPanel: true,
  showRightPanel: true,
  leftTab: 'outline',
  canvasViewport: 'fluid',
  canvasZoom: 100,
  isDraggingPaletteItem: false,
  activeSidebar: 'properties',
  isRevisionDropdownOpen: false,
  rightSidebarWidth: loadPanelWidth(),
  isResizingRightSidebar: false,
  searchQuery: '',
  saveDialog: DEFAULT_SAVE_DIALOG_STATE,
  jsonDiff: {
    isVisible: false,
    lines: [],
  },

  setMode: (mode) => {
    set((state) => {
      state.mode = mode;
    }, false, 'appbuilder/ui/setMode');
  },

  setCanvasViewport: (viewport) => {
    set((state) => {
      state.canvasViewport = viewport;
    }, false, 'appbuilder/ui/setCanvasViewport');
  },

  setCanvasZoom: (zoom) => {
    set((state) => {
      state.canvasZoom = zoom;
    }, false, 'appbuilder/ui/setCanvasZoom');
  },

  setLeftTab: (tab) => {
    set((state) => {
      if (state.showLeftPanel && state.leftTab === tab) {
        state.showLeftPanel = false;
      } else {
        state.leftTab = tab;
        state.showLeftPanel = true;
      }
    }, false, 'appbuilder/ui/setLeftTab');
  },

  // Independent 3-pane IDE: left explorer and right inspector stay open in parallel.
  setActiveSidebar: (sidebar) => {
    set((state) => {
      state.activeSidebar = sidebar;
      if (sidebar === 'components') {
        state.leftTab = 'components';
        state.showLeftPanel = true;
      } else if (sidebar === 'settings') {
        state.leftTab = 'settings';
        state.showLeftPanel = true;
      } else if (sidebar === 'properties') {
        state.showRightPanel = true;
      } else if (sidebar === 'none') {
        state.showRightPanel = false;
      }
    }, false, 'appbuilder/ui/setActiveSidebar');
  },

  toggleLeftPanel: (value) => {
    set((state) => {
      state.showLeftPanel = typeof value === 'boolean' ? value : !state.showLeftPanel;
    }, false, 'appbuilder/ui/toggleLeftPanel');
  },

  toggleRightPanel: (value) => {
    set((state) => {
      state.showRightPanel = typeof value === 'boolean' ? value : !state.showRightPanel;
      if (state.showRightPanel && state.activeSidebar !== 'properties' && state.activeSidebar !== 'settings') {
        state.activeSidebar = 'properties';
      }
    }, false, 'appbuilder/ui/toggleRightPanel');
  },

  setIsDraggingPaletteItem: (value) => {
    set((state) => {
      state.isDraggingPaletteItem = value;
    }, false, 'appbuilder/ui/setIsDraggingPaletteItem');
  },

  setRevisionDropdownOpen: (value) => {
    set((state) => {
      state.isRevisionDropdownOpen = value;
    }, false, 'appbuilder/ui/setRevisionDropdownOpen');
  },

  setRightSidebarWidth: (width) => {
    // 320..640 px (props/panelWidth); the dragged width is remembered per viewer.
    const clamped = clampPanelWidth(width);
    set((state) => {
      state.rightSidebarWidth = clamped;
    }, false, 'appbuilder/ui/setRightSidebarWidth');
    savePanelWidth(clamped);
  },

  setIsResizingRightSidebar: (value) => {
    set((state) => {
      state.isResizingRightSidebar = value;
    }, false, 'appbuilder/ui/setIsResizingRightSidebar');
  },

  setSearchQuery: (query) => {
    set((state) => {
      state.searchQuery = query;
    }, false, 'appbuilder/ui/setSearchQuery');
  },

  openSaveDialog: (payload) => {
    set((state) => {
      state.saveDialog = {
        isOpen: true,
        author: payload?.author ?? state.saveDialog.author ?? '',
        comment: payload?.comment ?? state.saveDialog.comment ?? '',
      };
    }, false, 'appbuilder/ui/openSaveDialog');
  },

  updateSaveDialog: (updates) => {
    set((state) => {
      state.saveDialog = {
        ...state.saveDialog,
        ...updates,
      };
    }, false, 'appbuilder/ui/updateSaveDialog');
  },

  closeSaveDialog: () => {
    set((state) => {
      state.saveDialog = { ...DEFAULT_SAVE_DIALOG_STATE };
    }, false, 'appbuilder/ui/closeSaveDialog');
  },

  showJsonDiff: (lines: JsonDiffLine[]) => {
    set((state) => {
      state.jsonDiff = {
        isVisible: true,
        lines,
      };
    }, false, 'appbuilder/ui/showJsonDiff');
  },

  hideJsonDiff: () => {
    set((state) => {
      state.jsonDiff = {
        isVisible: false,
        lines: [],
      };
    }, false, 'appbuilder/ui/hideJsonDiff');
  },
});
