import { useAppBuilderStore } from '../store';
import type { PageFiltersDef } from './model';
import { SETTINGS_KEY, parsePageFilters } from './model';
import { convertFilterBars } from './convert';

/** Writes the definition into the page settings (null removes it). An object, so MCP and AI agents read it as such. */
export const savePageFilters = (def: PageFiltersDef | null): void => {
  const store = useAppBuilderStore.getState();
  const settings: Record<string, any> = { ...(store.settings || {}) };
  if (def) settings[SETTINGS_KEY] = def; else delete settings[SETTINGS_KEY];
  store.setSettings(settings as Record<string, string>);
};

/** "Move into the page header": the page's filter bars become the definition and leave the layout (undo restores them). */
export const moveFilterBarsToHeader = (): boolean => {
  const store = useAppBuilderStore.getState();
  const result = convertFilterBars(store.containers, store.pageQueries, parsePageFilters(store.settings));
  if (!result) return false;
  store.setContainers(result.containers as any, { pushToHistory: true });
  savePageFilters(result.def);
  return true;
};

/** Opens the page settings at the card "Time range & filters" (editor only). */
export const openPageFilterSettings = (): void => {
  useAppBuilderStore.getState().setActiveSidebar('settings');
  const reveal = (tries: number) => {
    const section = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-prop-section="settings.pagefilters"]');
    if (!section) { if (tries > 0) requestAnimationFrame(() => reveal(tries - 1)); return; }
    if (section.dataset.open !== 'true') section.querySelector<HTMLButtonElement>('.apb-prop-section__header')?.click();
    section.scrollIntoView?.({ block: 'nearest' });
  };
  requestAnimationFrame(() => reveal(10));
};
