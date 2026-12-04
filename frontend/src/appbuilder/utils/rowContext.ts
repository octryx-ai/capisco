import { createContext, useContext } from 'react';

/**
 * The record a repeated container renders (Container.repeatQuery). Widgets
 * inside read it as {{row.<field>}} in any property - the binding layer
 * resolves it like {{selection.x}}, only per instance instead of per page.
 */
export const RowBindingContext = createContext<Record<string, any> | null>(null);

export const useRowBinding = (): Record<string, any> | null => useContext(RowBindingContext);
