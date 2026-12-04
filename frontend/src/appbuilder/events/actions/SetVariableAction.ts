/**
 * SetVariable Action
 *
 * Sets a global variable in the app state.
 * Variables can be referenced by other components via {{variables.name}}.
 */

import type { SetVariableActionConfig } from '../types';
import type { ActionStore, EventContext } from '../types';
import { resolveValue } from '../../utils/referenceResolver';

export async function setVariableAction(
  config: SetVariableActionConfig,
  context: EventContext,
  store: ActionStore
): Promise<any> {
  const { variableName, value } = config;

  console.log(`[SetVariableAction] Setting variable: ${variableName} = ${value}`);

  try {
    // Validate variable name
    if (!variableName || typeof variableName !== 'string') {
      throw new Error('Invalid variable name');
    }

    // Resolve value if it contains {{...}} references
    const resolvedValue = resolveValue(value, context.globalState);

    // Set variable in global state
    // This will be implemented in globalStateSlice
    if (store.getState().setGlobalVariable) {
      store.getState().setGlobalVariable(variableName, resolvedValue);
    } else {
      throw new Error('setGlobalVariable action not available in store');
    }

    console.log(`[SetVariableAction] Variable set successfully: ${variableName} = ${resolvedValue}`);

    return {
      success: true,
      variableName,
      value: resolvedValue,
    };
  } catch (error) {
    console.error(`[SetVariableAction] Failed to set variable:`, error);
    throw error;
  }
}
