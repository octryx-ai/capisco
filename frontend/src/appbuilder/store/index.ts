import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';

import { AppBuilderStore } from './types';
import { createLayoutSlice } from './slices/layoutSlice';
import { createSelectionSlice } from './slices/selectionSlice';
import { createHistorySlice } from './slices/historySlice';
import { createUiSlice } from './slices/uiSlice';
import { createDataSlice } from './slices/dataSlice';
import { createQuerySlice } from './slices/querySlice';
import { createGridSlice } from './slices/gridSlice';
import { createGlobalStateSlice } from './slices/globalStateSlice';
import { createPageQuerySlice } from './slices/pageQuerySlice';
import { registerAppBuilderStore } from './storeRegistry';

export const useAppBuilderStore = create<AppBuilderStore>()(
  devtools(
    immer((...args) => ({
      ...createLayoutSlice(...args),
      ...createSelectionSlice(...args),
      ...createHistorySlice(...args),
      ...createUiSlice(...args),
      ...createDataSlice(...args),
      ...createQuerySlice(...args),
      ...createGridSlice(...args),
      ...createGlobalStateSlice(...args),
      ...createPageQuerySlice(...args),
    })),
    { name: 'AppBuilderStore' }
  )
);

// Modules the store loads itself obtain it through this rather than by
// importing back into this file - see storeRegistry.
registerAppBuilderStore(useAppBuilderStore);

// Dev diagnostics: make the store inspectable in the browser (read-only use).
if (typeof window !== 'undefined') {
  (window as any).__appBuilderStore = useAppBuilderStore;
}

export * from './types';
