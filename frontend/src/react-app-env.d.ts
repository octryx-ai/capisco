/// <reference types="vite/client" />

/**
 * Types for `process.env.REACT_APP_*`, which Vite replaces at build time (each name needs an entry under `define` in
 * vite.config). Only these names are declared instead of `@types/node`, because the browser code has no Node runtime.
 */
declare const process: {
  env: {
    REACT_APP_BACKEND_URL?: string;
    REACT_APP_API_URL?: string;
    REACT_APP_ENABLE_LOGS?: string;
    REACT_APP_DEBUG_MODE?: string;
    REACT_APP_TABLE_ROW_LIMIT?: string;
    REACT_APP_TABLE_ROW_LIMIT_FACTOR?: string;
    REACT_APP_TABLE_ROW_LIMIT_MAX?: string;
    REACT_APP_TABLE_COUNT_BUDGET_MS?: string;
  };
};
