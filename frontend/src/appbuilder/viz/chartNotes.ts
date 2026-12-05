import { createContext } from 'react';

/**
 * Whether the notes under a chart (truncation, skipped rows, hints) get their own line. A widget switches them off
 * with properties.showNotes 'false'; they then live in the title's tooltip instead of disappearing.
 */
export const ChartNotesContext = createContext(true);

export const notesShown = (props?: Record<string, unknown> | null): boolean => props?.showNotes !== false && props?.showNotes !== 'false';
