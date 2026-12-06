/**
 * Global State Slice
 *
 * Manages global variables, component states and query states.
 * Enables reference resolution ({{variables.name}}, {{components.id.property}}).
 */

import { StateCreator } from 'zustand';

// ============================================================================
// Types
// ============================================================================

export interface GlobalStateSlice {
  // Global Variables (user-defined)
  variables: Record<string, any>;

  // Component States (exposed variables)
  componentStates: Record<string, Record<string, any>>;

  // Query States (query results)
  queryStates: Record<string, QueryState>;

  // Global System Values
  globals: {
    theme: 'light' | 'dark';
    currentUser: any | null;
    urlParams: Record<string, string>;
    environment: string;
  };

  // Actions
  setGlobalVariable: (key: string, value: any) => void;
  getGlobalVariable: (key: string) => any;
  deleteGlobalVariable: (key: string) => void;
  clearAllVariables: () => void;

  setComponentState: (componentId: string, state: Record<string, any>) => void;
  getComponentState: (componentId: string) => Record<string, any> | undefined;
  deleteComponentState: (componentId: string) => void;

  setQueryState: (queryId: string, state: QueryState) => void;
  getQueryState: (queryId: string) => QueryState | undefined;
  deleteQueryState: (queryId: string) => void;

  setGlobalTheme: (theme: 'light' | 'dark') => void;
  setCurrentUser: (user: any) => void;
  setUrlParams: (params: Record<string, string>) => void;
  setEnvironment: (environment: string) => void;

  // Utility
  getAllState: () => GlobalStateSnapshot;
}

export interface QueryState {
  data: any;
  isLoading: boolean;
  error: any;
  lastRun: string | null;
  // Query monitor metrics
  durationMs?: number;
  queueMs?: number;
  phase?: 'queued' | 'running' | 'complete' | 'error';
  traceId?: string;
  rowCount?: number;
  runCount?: number;
  /**
   * The result is cut off at the load limit - there are more rows than are
   * here. Whoever displays this data must not present it as the complete
   * result and must not filter over it silently.
   */
  truncated?: boolean;
  /** kind=provider: required parameters without a value - the query was not sent and waits for input. */
  needsInput?: string[];
  /** The limit the data was loaded with (null = the server's limit). */
  limit?: number | null;
  /** kind=chart only: what each answer column is, the resolved time range and the server time. */
  chart?: {
    columns: Array<{
      name: string;
      role: string;
      type?: string;
      grain?: string;
      label?: string;
      format?: string;
      metric?: string;
      offset?: string;
      output?: string;
    }>;
    range: { from: string; to: string; timeZone?: string | null } | null;
    executionTimeMs: number;
    /** cross-filter fields the server applied / ignored (chart descriptions with crossFilter: true) */
    crossFilter?: { applied: string[]; ignored: string[] } | null;
  };
}

export interface GlobalStateSnapshot {
  variables: Record<string, any>;
  componentStates: Record<string, Record<string, any>>;
  queryStates: Record<string, QueryState>;
  globals: {
    theme: 'light' | 'dark';
    currentUser: any | null;
    urlParams: Record<string, string>;
    environment: string;
  };
}

// ============================================================================
// Slice Creator
// ============================================================================

export const createGlobalStateSlice: StateCreator<GlobalStateSlice, [], [], GlobalStateSlice> = (set, get) => ({
  // Initial State
  variables: {},
  componentStates: {},
  queryStates: {},
  globals: {
    theme: 'light',
    currentUser: null,
    urlParams: {},
    environment: 'development'
  },

  // Variable Actions
  setGlobalVariable: (key: string, value: any) => {
    console.log(`[GlobalState] setVariable: ${key} =`, value);
    set(state => ({
      variables: {
        ...state.variables,
        [key]: value
      }
    }));
  },

  getGlobalVariable: (key: string) => {
    return get().variables[key];
  },

  deleteGlobalVariable: (key: string) => {
    set(state => {
      const newVariables = { ...state.variables };
      delete newVariables[key];
      return { variables: newVariables };
    });
  },

  clearAllVariables: () => {
    set({ variables: {} });
  },

  // Component State Actions
  setComponentState: (componentId: string, state: Record<string, any>) => {
    console.log(`[GlobalState] setComponentState: ${componentId}`, state);
    set(prevState => ({
      componentStates: {
        ...prevState.componentStates,
        [componentId]: state
      }
    }));
  },

  getComponentState: (componentId: string) => {
    return get().componentStates[componentId];
  },

  deleteComponentState: (componentId: string) => {
    set(state => {
      const newStates = { ...state.componentStates };
      delete newStates[componentId];
      return { componentStates: newStates };
    });
  },

  // Query State Actions
  setQueryState: (queryId: string, state: QueryState) => {
    console.log(`[GlobalState] setQueryState: ${queryId}`, state);
    set(prevState => ({
      queryStates: {
        ...prevState.queryStates,
        [queryId]: state
      }
    }));
  },

  getQueryState: (queryId: string) => {
    return get().queryStates[queryId];
  },

  deleteQueryState: (queryId: string) => {
    set(state => {
      const newStates = { ...state.queryStates };
      delete newStates[queryId];
      return { queryStates: newStates };
    });
  },

  // Global System Actions
  setGlobalTheme: (theme: 'light' | 'dark') => {
    set(state => ({
      globals: {
        ...state.globals,
        theme
      }
    }));
  },

  setCurrentUser: (user: any) => {
    set(state => ({
      globals: {
        ...state.globals,
        currentUser: user
      }
    }));
  },

  setUrlParams: (params: Record<string, string>) => {
    set(state => ({
      globals: {
        ...state.globals,
        urlParams: params
      }
    }));
  },

  setEnvironment: (environment: string) => {
    set(state => ({
      globals: {
        ...state.globals,
        environment
      }
    }));
  },

  // Utility
  getAllState: () => {
    const state = get();
    return {
      variables: state.variables,
      componentStates: state.componentStates,
      queryStates: state.queryStates,
      globals: state.globals
    };
  }
});
