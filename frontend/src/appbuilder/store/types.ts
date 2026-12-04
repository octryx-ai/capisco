import { StateCreator } from 'zustand';
import type { AxiosRequestHeaders } from 'axios';

import { Container, ContainerComponent, Dataset, DataSource } from '../types';
import { Revision } from '../types/design';
import type { SaveLayoutMeta } from '../services/designService';
import { GlobalStateSlice } from './slices/globalStateSlice';
import { PageQuerySlice } from './slices/pageQuerySlice';

export type AppMode = 'edit' | 'split' | 'preview' | 'code' | 'lineage';
export type SidebarType = 'components' | 'settings' | 'properties' | 'none';
export type LeftActivityTab = 'outline' | 'components' | 'data' | 'settings';
export type CanvasViewportPreset = 'fluid' | 'desktop' | 'laptop' | 'tablet' | 'mobile';
export type CanvasZoomPreset = 'fit' | 100 | 85 | 75;

export interface ComponentSelection {
  containerId: string;
  componentId: string;
}

export type JsonDiffLineType = 'unchanged' | 'added' | 'removed';

export interface JsonDiffLine {
  type: JsonDiffLineType;
  content: string;
  lineNumber?: number;
}

export interface JsonDiffState {
  isVisible: boolean;
  lines: JsonDiffLine[];
}

export interface SaveDialogState {
  isOpen: boolean;
  author: string;
  comment: string;
}

export interface LoadingState {
  page: boolean;
  datasets: boolean;
  dataSources: boolean;
  revisions: boolean;
}

export interface ErrorState {
  page: string | null;
  datasets: string | null;
  dataSources: string | null;
  revisions: string | null;
}

export interface LayoutSlice {
  containers: Container[];
  settings: Record<string, string>;
  /**
   * The loaded layout document in its original form. The page IS this JSON;
   * on save the editor replaces only containers/queries/settings and leaves
   * every other key verbatim - including unknown ones.
   */
  layoutDocument: Record<string, unknown>;
  setLayoutDocument: (document: Record<string, unknown>) => void;
  /** The JSON that gets saved (and that the code view shows). */
  buildLayoutJson: () => string;
  setContainers: (containers: Container[], options?: { pushToHistory?: boolean; syncSelection?: boolean }) => void;
  addContainer: (container: Container, options?: { pushToHistory?: boolean }) => void;
  removeContainer: (containerId: string, options?: { pushToHistory?: boolean }) => void;
  updateContainer: (
    containerId: string,
    updater: Partial<Container> | ((container: Container) => Container),
    options?: { pushToHistory?: boolean }
  ) => void;
  updateComponent: (
    containerId: string,
    componentId: string,
    updater: Partial<ContainerComponent> | ((component: ContainerComponent) => ContainerComponent),
    options?: { pushToHistory?: boolean }
  ) => void;
  setSettings: (settings: Record<string, string>) => void;
  updateSettings: (updates: Partial<Record<string, string>>) => void;
  loadPageLayout: (options: LoadPageLayoutOptions) => Promise<void>;
  savePageLayoutDraft: (options: SavePageLayoutOptions) => Promise<any>;
  publishPageLayoutVersion: (options: PublishPageLayoutOptions) => Promise<any>;
}

export interface SelectionSlice {
  selectedContainerId: string | null;
  selectedComponents: ComponentSelection[];
  anchorComponentId: string | null;
  selectContainer: (containerId: string | null, options?: { resetComponentSelection?: boolean }) => void;
  selectComponent: (
    selection: ComponentSelection,
    options?: { multi?: boolean; toggle?: boolean; replace?: boolean }
  ) => void;
  setSelectedComponents: (selections: ComponentSelection[]) => void;
  clearSelection: () => void;
  syncSelectionWithContainers: () => void;
}

export interface HistorySlice {
  history: {
    past: Container[][];
    future: Container[][];
  };
  pushHistorySnapshot: (snapshot?: Container[]) => void;
  undo: () => void;
  redo: () => void;
  clearHistory: () => void;
}

export interface UiSlice {
  mode: AppMode;
  showLeftPanel: boolean;
  showRightPanel: boolean;
  leftTab: LeftActivityTab;
  canvasViewport: CanvasViewportPreset;
  canvasZoom: CanvasZoomPreset;
  isDraggingPaletteItem: boolean;
  activeSidebar: SidebarType;
  isRevisionDropdownOpen: boolean;
  rightSidebarWidth: number;
  isResizingRightSidebar: boolean;
  searchQuery: string;
  saveDialog: SaveDialogState;
  jsonDiff: JsonDiffState;
  setMode: (mode: AppMode) => void;
  setActiveSidebar: (sidebar: SidebarType) => void;
  setLeftTab: (tab: LeftActivityTab) => void;
  setCanvasViewport: (viewport: CanvasViewportPreset) => void;
  setCanvasZoom: (zoom: CanvasZoomPreset) => void;
  toggleLeftPanel: (value?: boolean) => void;
  toggleRightPanel: (value?: boolean) => void;
  setIsDraggingPaletteItem: (value: boolean) => void;
  setRevisionDropdownOpen: (value: boolean) => void;
  setRightSidebarWidth: (width: number) => void;
  setIsResizingRightSidebar: (value: boolean) => void;
  setSearchQuery: (query: string) => void;
  openSaveDialog: (payload?: Partial<Omit<SaveDialogState, 'isOpen'>>) => void;
  closeSaveDialog: () => void;
  updateSaveDialog: (updates: Partial<Omit<SaveDialogState, 'isOpen'>>) => void;
  showJsonDiff: (lines: JsonDiffLine[]) => void;
  hideJsonDiff: () => void;
}

export interface DataSlice {
  datasets: Dataset[];
  dataSources: DataSource[];
  revisions: Revision[];
  currentRevisionId: string | null;
  loading: LoadingState;
  errors: ErrorState;
  setDatasets: (datasets: Dataset[]) => void;
  setDataSources: (dataSources: DataSource[]) => void;
  setRevisions: (revisions: Revision[]) => void;
  addRevision: (revision: Revision) => void;
  setCurrentRevision: (revisionId: string | null) => void;
  setLoading: <K extends keyof LoadingState>(key: K, value: boolean) => void;
  setError: <K extends keyof ErrorState>(key: K, value: string | null) => void;
  resetDataState: () => void;
  loadDatasets: () => Promise<void>;
  loadDataSources: () => Promise<void>;
  loadRevisions: (options: LoadRevisionsOptions) => Promise<Revision[]>;
}

export interface QueryResult {
  columns: string[];
  rows: any[];
  raw?: any;
}

export interface QueryRecord {
  datasetId: string;
  queryText: string;
  result?: QueryResult;
  isRunning: boolean;
  error: string | null;
  lastRunAt?: string;
}

export interface QuerySlice {
  queryPanel: {
    isExpanded: boolean;
    panelHeight: number;
    isDragging: boolean;
    selectedDatasetId: string | null;
  };
  queryRecords: Record<string, QueryRecord>;
  toggleQueryPanel: (value?: boolean) => void;
  setQueryPanelHeight: (height: number) => void;
  setQueryPanelDragging: (value: boolean) => void;
  selectDatasetForQuery: (datasetId: string | null) => void;
  updateQueryText: (datasetId: string, queryText: string) => void;
  runDatasetQuery: (datasetId: string) => Promise<void>;
  clearQueryResult: (datasetId: string) => void;
}

export interface GridSlice {
  subContainerWidths: Record<string, number>;
  subContainerHeights: Record<string, number>;
  currentDragCanvasId: string | null;
  setSubContainerWidth: (id: string, width: number) => void;
  resetSubContainerWidths: (ids?: string[]) => void;
  setSubContainerHeight: (id: string, height: number) => void;
  resetSubContainerHeights: (ids?: string[]) => void;
  setCurrentDragCanvasId: (id: string | null) => void;
}

export type AppBuilderStore = LayoutSlice & SelectionSlice & HistorySlice & UiSlice & DataSlice & QuerySlice & GridSlice & GlobalStateSlice & PageQuerySlice;

export type AppBuilderStateCreator<T> = StateCreator<
  AppBuilderStore,
  [['zustand/devtools', never], ['zustand/immer', never]],
  [],
  T
>;

export const MAX_HISTORY_LENGTH = 50;

export interface LoadPageLayoutOptions {
  backendUrl: string;
  headers: AxiosRequestHeaders;
  pageId?: string;
  fallbackKey?: string;
}

export interface SavePageLayoutOptions {
  backendUrl: string;
  headers: AxiosRequestHeaders;
  pageId: string;
  layoutJson: string;
  meta?: SaveLayoutMeta;
  fallbackKey?: string;
}

export interface PublishPageLayoutOptions {
  backendUrl: string;
  headers: AxiosRequestHeaders;
  pageId: string;
  author?: string;
}

export interface LoadRevisionsOptions {
  backendUrl: string;
  headers: AxiosRequestHeaders;
  pageId: string;
}
