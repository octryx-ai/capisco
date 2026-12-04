import { useEffect, useState } from 'react';
import { useAppBuilderStore } from '../store';
import EventManager from '../events/EventManager';

/** Loads editor pick lists, initializes the event manager and registers custom widgets. */
export const useStudioBootstrap = () => {
  const loadDatasets = useAppBuilderStore((state) => state.loadDatasets);
  const loadDataSources = useAppBuilderStore((state) => state.loadDataSources);
  useEffect(() => {
    void loadDatasets();
    void loadDataSources();
  }, [loadDatasets, loadDataSources]);

  useEffect(() => {
    EventManager.setStore(useAppBuilderStore);
    console.log('[AppBuilder] EventManager initialized');
  }, []);

  // The version bump re-renders the builder so the palette lists the newly registered widgets.
  const [, setCustomWidgetsVersion] = useState(0);
  useEffect(() => {
    import('../modules/customwidget/loadCustomWidgets').then(({ loadCustomWidgets }) =>
      loadCustomWidgets().then(() => setCustomWidgetsVersion(v => v + 1))
    );
  }, []);
};
