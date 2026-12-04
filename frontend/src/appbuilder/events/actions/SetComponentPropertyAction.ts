/**
 * SetComponentProperty Action
 *
 * Sets a property on a component (e.g. disabled, label, visible).
 * Enables dynamic component manipulation via events.
 */

import type { SetComponentPropertyActionConfig } from '../types';
import type { ActionStore, EventContext } from '../types';
import { resolveValue } from '../../utils/referenceResolver';

export async function setComponentPropertyAction(
  config: SetComponentPropertyActionConfig,
  context: EventContext,
  store: ActionStore
): Promise<any> {
  const { componentId, propertyPath, value } = config;

  console.log(`[SetComponentPropertyAction] Setting ${propertyPath} on ${componentId} to ${value}`);

  try {
    // Validate inputs
    if (!componentId || typeof componentId !== 'string') {
      throw new Error('Invalid component ID');
    }

    if (!propertyPath || typeof propertyPath !== 'string') {
      throw new Error('Invalid property path');
    }

    // Resolve value if it contains {{...}} references
    const resolvedValue = resolveValue(value, context.globalState);

    // Find component in containers
    const containers = store.getState().containers;
    let targetContainer = null;
    let targetComponent = null;

    for (const container of containers) {
      const component = container.components.find((c: any) => c.id === componentId);
      if (component) {
        targetContainer = container;
        targetComponent = component;
        break;
      }
    }

    if (!targetComponent || !targetContainer) {
      throw new Error(`Component not found: ${componentId}`);
    }

    // Parse property path (e.g. "properties.disabled" -> ["properties", "disabled"])
    const pathParts = propertyPath.split('.');

    // Update component using store's updateComponent
    if (store.getState().updateComponent) {
      store.getState().updateComponent(
        targetContainer.id,
        componentId,
        (component: any) => {
          const updated = { ...component };

          // Navigate to the target property and update it
          let current: any = updated;
          for (let i = 0; i < pathParts.length - 1; i++) {
            const part = pathParts[i];
            if (!current[part]) {
              current[part] = {};
            }
            current = current[part];
          }

          // Set the final property
          const finalKey = pathParts[pathParts.length - 1];
          current[finalKey] = resolvedValue;

          return updated;
        },
        { pushToHistory: false } // Don't push to history for event-driven changes
      );

      console.log(`[SetComponentPropertyAction] Property set successfully`);

      return {
        success: true,
        componentId,
        propertyPath,
        value: resolvedValue,
      };
    } else {
      throw new Error('updateComponent action not available in store');
    }
  } catch (error) {
    console.error(`[SetComponentPropertyAction] Failed to set property:`, error);
    throw error;
  }
}
