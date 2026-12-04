import { cloneContainers } from '../cloneContainers';
import type { Container } from '../../types';
import { AppBuilderStateCreator, LayoutSlice, LoadPageLayoutOptions, SavePageLayoutOptions, PublishPageLayoutOptions } from '../types';
import { fetchPageLayout, publishPageLayout, savePageLayout } from '../../services/designService';
import { generateLayoutJson } from '../../utils/layout';
import { translate } from '../../utils/translate';

const layoutRequests = new WeakMap<object, number>();

const DEFAULT_SETTINGS: Record<string, string> = {};

/**
 * Reads the layout JSON as a whole: it is the page itself, and the editor later replaces only the sections it edits.
 * Everything else, including unknown keys, goes back out unchanged.
 */
const parseLayoutDocument = (layoutJson?: string): Record<string, unknown> => {
  if (!layoutJson) {
    return {};
  }

  try {
    const parsed = JSON.parse(layoutJson);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    console.error('Error parsing layout JSON:', error);
    return {};
  }
};

/** Named page queries from the document (the "queries" section). */
const queriesOf = (document: Record<string, unknown>): any[] => (Array.isArray(document.queries) ? (document.queries as any[]) : []);

/**
 * Containers from the document, verbatim: nothing is normalised here.
 * Defaults live where they are read (utils/containerDefaults), so they are never written into saved pages.
 */
const containersOf = (document: Record<string, unknown>): Container[] => (Array.isArray(document.containers) ? (document.containers as Container[]) : []);

/** Page settings live IN the layout document, not beside it. */
const settingsOf = (document: Record<string, unknown>): Record<string, string> | null =>
  document.settings && typeof document.settings === 'object' && !Array.isArray(document.settings) ? (document.settings as Record<string, string>) : null;

/**
 * Local draft, a last resort for when the backend was unreachable.
 * Reads both the current `layoutJson` form and older drafts with the containers beside it.
 */
const readDraftFromStorage = (storageKey: string): { document: Record<string, unknown>; settings: Record<string, string> } | null => {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const draft = window.localStorage.getItem(storageKey);
    if (!draft) {
      return null;
    }
    const parsed = JSON.parse(draft);
    const document =
      typeof parsed?.layoutJson === 'string'
        ? parseLayoutDocument(parsed.layoutJson)
        : parsed && typeof parsed === 'object'
          ? (parsed as Record<string, unknown>)
          : {};
    const settings =
      settingsOf(document) ?? (parsed?.settings && typeof parsed.settings === 'object' ? (parsed.settings as Record<string, string>) : DEFAULT_SETTINGS);
    return { document, settings };
  } catch (error) {
    console.error('Error reading draft from storage:', error);
    return null;
  }
};

const writeDraftToStorage = (storageKey: string, payload: { layoutJson: string; settings: Record<string, string> }) => {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.setItem(storageKey, JSON.stringify(payload));
  } catch (error) {
    console.error('Error writing draft to storage:', error);
  }
};

const isFunctionUpdater = <T>(updater: unknown): updater is (value: T) => T => typeof updater === 'function';

export const createLayoutSlice: AppBuilderStateCreator<LayoutSlice> = (set, get) => ({
  containers: [],
  settings: {},
  // The most recently loaded layout document. It is the truth: on save every
  // key the editor does not edit goes back out unchanged - including the ones
  // it does not know at all.
  layoutDocument: {},

  setLayoutDocument: document => {
    set(
      state => {
        state.layoutDocument = JSON.parse(JSON.stringify(document ?? {}));
      },
      false,
      'appbuilder/layout/setDocument'
    );
  },

  /**
   * The JSON that gets saved: the loaded document + the three sections the
   * editor owns. Saving and the code view use the same path, so that the
   * editor never displays anything other than what it writes.
   */
  buildLayoutJson: () => {
    const { layoutDocument, containers, settings, pageQueries } = get();
    return generateLayoutJson(layoutDocument, {
      containers,
      queries: Object.values(pageQueries || {}),
      settings
    });
  },

  setContainers: (containers, options = {}) => {
    const { pushToHistory = false, syncSelection = true } = options;
    if (pushToHistory) {
      get().pushHistorySnapshot();
    }

    set(
      state => {
        state.containers = cloneContainers(containers);
      },
      false,
      'appbuilder/layout/setContainers'
    );

    if (syncSelection) {
      get().syncSelectionWithContainers();
    }
  },

  addContainer: (container, options = {}) => {
    const { pushToHistory = false } = options;
    if (pushToHistory) {
      get().pushHistorySnapshot();
    }

    set(
      state => {
        state.containers.push(JSON.parse(JSON.stringify(container)));
      },
      false,
      'appbuilder/layout/addContainer'
    );
  },

  removeContainer: (containerId, options = {}) => {
    const { pushToHistory = false } = options;
    if (pushToHistory) {
      get().pushHistorySnapshot();
    }

    set(
      state => {
        state.containers = state.containers.filter(container => container.id !== containerId);
      },
      false,
      'appbuilder/layout/removeContainer'
    );

    const { selectedContainerId } = get();
    if (selectedContainerId === containerId) {
      get().selectContainer(null);
    }
    get().syncSelectionWithContainers();
  },

  updateContainer: (containerId, updater, options = {}) => {
    const { pushToHistory = false } = options;
    if (pushToHistory) {
      get().pushHistorySnapshot();
    }

    set(
      state => {
        const target = state.containers.find(container => container.id === containerId);
        if (!target) {
          return;
        }

        if (isFunctionUpdater<typeof target>(updater)) {
          const result = updater(JSON.parse(JSON.stringify(target)));
          Object.assign(target, result);
        } else {
          Object.assign(target, updater);
        }
      },
      false,
      'appbuilder/layout/updateContainer'
    );
  },

  updateComponent: (containerId, componentId, updater, options = {}) => {
    const { pushToHistory = false } = options;
    if (pushToHistory) {
      get().pushHistorySnapshot();
    }

    set(
      state => {
        const container = state.containers.find(c => c.id === containerId);
        if (!container) {
          return;
        }
        const component = container.components.find(c => c.id === componentId);
        if (!component) {
          return;
        }

        if (isFunctionUpdater<typeof component>(updater)) {
          const result = updater(JSON.parse(JSON.stringify(component)));
          Object.assign(component, result);
        } else {
          Object.assign(component, updater);
        }
      },
      false,
      'appbuilder/layout/updateComponent'
    );

    get().syncSelectionWithContainers();
  },

  setSettings: settings => {
    set(
      state => {
        state.settings = { ...settings };
      },
      false,
      'appbuilder/layout/setSettings'
    );
  },

  updateSettings: updates => {
    set(
      state => {
        state.settings = {
          ...state.settings,
          ...updates
        };
      },
      false,
      'appbuilder/layout/updateSettings'
    );
  },

  loadPageLayout: async ({ backendUrl, headers, pageId, fallbackKey }: LoadPageLayoutOptions) => {
    const request = (layoutRequests.get(get) ?? 0) + 1;
    layoutRequests.set(get, request);
    const isCurrent = () => layoutRequests.get(get) === request;
    const storageKey = fallbackKey ?? `appbuilder-page-${pageId ?? 'default'}`;
    const { setLoading, setError, setContainers, setSettings, setLayoutDocument, clearSelection, clearHistory } = get();

    setLoading('page', true);
    setError('page', null);

    /**
     * Take over the whole document and hand out the sections the editor edits.
     * What is not read here is not lost - it stays in the document and goes
     * back out again on save.
     */
    const applyDocument = (document: Record<string, unknown>, settingsOverride?: Record<string, string>) => {
      setLayoutDocument(document);
      setContainers(containersOf(document), { pushToHistory: false, syncSelection: true });
      setSettings(settingsOverride ?? settingsOf(document) ?? DEFAULT_SETTINGS);
      get().setPageQueries(queriesOf(document) as any);
      clearSelection();
      clearHistory();
    };

    try {
      if (!pageId) {
        const draft = readDraftFromStorage(storageKey);
        if (draft) {
          applyDocument(draft.document, draft.settings);
        } else {
          applyDocument({});
        }
        return;
      }

      const payload = await fetchPageLayout(backendUrl, headers, pageId);
      if (!isCurrent()) return;
      const document = parseLayoutDocument(payload?.layoutJson);
      // Page settings live in the document; an old caller passing them beside it (payload.settings) is still served.
      const settingsBesideDocument = payload?.settings && typeof payload.settings === 'object' ? (payload.settings as Record<string, string>) : undefined;

      applyDocument(document, settingsOf(document) ?? settingsBesideDocument);
      // The editor loads the draft; the first entry of /revisions may instead be a published version.
      const loadedVersion = Number(payload?.version);
      if (Number.isFinite(loadedVersion) && loadedVersion > 0) {
        set(
          state => {
            state.currentRevisionId = loadedVersion >= 1000 ? `${Math.floor(loadedVersion / 1000)}.0` : `0.${loadedVersion}`;
          },
          false,
          'appbuilder/layout/loadedRevision'
        );
      }
      // Startup runs as in the viewer: the editor should show the same real
      // data. This is a ONE-OFF run when the page loads - the keystroke
      // problem (autoRun=false in the query editor) is untouched.
      void (get() as any).runQueriesOnLoad?.();
    } catch (error) {
      if (!isCurrent()) return;
      console.error('Error loading page layout:', error);
      const draft = readDraftFromStorage(storageKey);
      if (draft) {
        applyDocument(draft.document, draft.settings);
        return;
      }

      applyDocument({});
      setError('page', translate('editor.layoutLoadFailed', 'The layout could not be loaded'));
    } finally {
      if (isCurrent()) setLoading('page', false);
    }
  },

  savePageLayoutDraft: async ({ backendUrl, headers, pageId, layoutJson, meta, fallbackKey }: SavePageLayoutOptions) => {
    const storageKey = fallbackKey ?? `appbuilder-page-${pageId ?? 'default'}`;
    const { setLoading, setError, settings, loadRevisions } = get();

    setLoading('page', true);
    setError('page', null);

    try {
      const response = await savePageLayout(backendUrl, headers, pageId, layoutJson, meta);
      await loadRevisions({ backendUrl, headers, pageId });
      return response;
    } catch (error) {
      console.error('Error saving page layout:', error);
      writeDraftToStorage(storageKey, { layoutJson, settings });
      setError('page', translate('editor.layoutSaveFailed', 'The layout could not be saved'));
      throw error;
    } finally {
      setLoading('page', false);
    }
  },

  publishPageLayoutVersion: async ({ backendUrl, headers, pageId, author }: PublishPageLayoutOptions) => {
    const { setLoading, setError, loadRevisions } = get();

    setLoading('page', true);
    setError('page', null);

    try {
      const response = await publishPageLayout(backendUrl, headers, pageId, author);
      await loadRevisions({ backendUrl, headers, pageId });
      return response;
    } catch (error) {
      console.error('Error publishing layout:', error);
      setError('page', translate('editor.layoutPublishFailed', 'The layout could not be published'));
      throw error;
    } finally {
      setLoading('page', false);
    }
  }
});
