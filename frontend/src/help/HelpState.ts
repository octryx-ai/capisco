import { createContext, useContext } from 'react';

export type HelpPanelState = {
  open: boolean;
  toggle: () => void;
  show: () => void;
  close: () => void;
  /** The button that opened the panel gets focus back when it closes. */
  registerTrigger: (el: HTMLElement | null) => void;
};

/** Separate from the components so hot reload keeps the context identity. */
export const HelpState = createContext<HelpPanelState | null>(null);
export const useHelpPanel = () => useContext(HelpState);
export const HELP_PANEL_ID = 'apb-help-panel';
