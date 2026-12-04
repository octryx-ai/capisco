import { useRowBinding } from '../utils/rowContext';
import { resolveHandlerRowBindings } from '../utils/binding';
/**
 * useEventManager Hook
 *
 * Provides access to EventManager with store integration.
 */

import { useEffect } from 'react';
import { useAppBuilderStore } from '../store';
import EventManager from '../events/EventManager';

/**
 * Initialize EventManager with store
 */
export function useEventManagerInit() {
  const store = useAppBuilderStore;

  useEffect(() => {
    // Initialize EventManager with store
    EventManager.setStore(store);
  }, [store]);
}

/**
 * Fire event on component
 */
export function useFireEvent(componentId: string) {
  // Inside a repeated container the handlers act on that instance's record.
  const row = useRowBinding();
  const globalState = useAppBuilderStore((state) => state.getAllState());
  const componentState = useAppBuilderStore((state) => state.getComponentState(componentId));

  return async (eventName: string, eventData?: any) => {
    const component = useAppBuilderStore.getState().containers
      .flatMap((c) => c.components)
      .find((c) => c.id === componentId);

    if (!component || !component.events || !component.events[eventName]) {
      console.log(`[useFireEvent] No handlers for ${eventName} on ${componentId}`);
      return;
    }

    const handlers = resolveHandlerRowBindings(component.events[eventName], row);

    const context = {
      componentId,
      componentState: componentState || {},
      globalState,
      event: eventData,
      triggeredBy: componentId,
    };

    const result = await EventManager.executeEvent(
      componentId,
      eventName,
      context,
      handlers
    );

    if (!result.success) {
      console.error(`[useFireEvent] Event execution failed:`, result);
    }

    return result;
  };
}
