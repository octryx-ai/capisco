/**
 * Lookup point for the App Builder store, used by helpers like textResolve that the store itself loads.
 * It imports nothing at runtime, breaking the store -> pageQuerySlice -> textResolve cycle that crashed startup.
 */
import type { useAppBuilderStore } from './index';

type AppBuilderStoreHook = typeof useAppBuilderStore;

let registeredStore: AppBuilderStoreHook | null = null;

export const registerAppBuilderStore = (store: AppBuilderStoreHook): void => {
  registeredStore = store;
};

/** null as long as the store has not been created (e.g. in a unit test). */
export const getAppBuilderStore = (): AppBuilderStoreHook | null => registeredStore;
