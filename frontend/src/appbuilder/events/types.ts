/**
 * Event System Types
 *
 * Defines all types for the event handler system.
 * Enables component interactions through structured events.
 */

import type { GlobalStateSnapshot } from '../store/slices/globalStateSlice';

// ============================================================================
// Event Action Types
// ============================================================================

/**
 * Available action types for event handlers
 */
export type EventActionType =
  | 'runWorkflow'                 // Execute a backend workflow (preferred)
  | 'runQuery'                    // Execute a query
  | 'setVariable'                 // Set a global variable
  | 'setComponentProperty'        // Set a component property
  | 'showNotification'            // Show notification/toast
  | 'showModal'                   // Show modal/dialog
  | 'closeModal'                  // Close modal/dialog
  | 'showDrawer'                  // Open a drawer container (side panel)
  | 'closeDrawer'                 // Close a drawer container
  | 'navigate'                    // Navigate to URL/page
  | 'logout'                      // Logout user
  | 'runJavaScript'               // Execute custom JavaScript
  | 'copyToClipboard'             // Copy text to clipboard
  | 'downloadFile'                // Download file
  | 'openUrl';                    // Open URL in new tab

// ============================================================================
// Action Configurations
// ============================================================================

/**
 * Configuration for the RunQuery action
 */
export interface RunQueryActionConfig {
  queryId: string;
  parameters?: Record<string, any>;
  showLoadingState?: boolean;
  onSuccessEvent?: string;        // Fire another event on success
  onErrorEvent?: string;          // Fire another event on error
}

/**
 * Configuration for the SetVariable action
 */
export interface SetVariableActionConfig {
  variableName: string;
  value: any;                     // Can contain {{...}} references
}

/**
 * Configuration for the SetComponentProperty action
 */
export interface SetComponentPropertyActionConfig {
  componentId: string;
  propertyPath: string;           // e.g. "properties.disabled" or "properties.label"
  value: any;                     // Can contain {{...}} references
}

/**
 * Configuration for the ShowNotification action
 */
export interface ShowNotificationActionConfig {
  message: string;                // Can contain {{...}} references
  type: 'success' | 'error' | 'warning' | 'info';
  duration?: number;              // ms (default: 3000)
}

/**
 * Configuration of the ShowDrawer / CloseDrawer actions: the id of a container with presentation 'drawer', plus `data`
 * (showDrawer only) readable inside as {{drawer.<field>}}. closeDrawer without drawerId closes every open drawer.
 */
export interface ShowDrawerActionConfig {
  drawerId: string;
  data?: Record<string, any>;
}

/**
 * Configuration for the ShowModal action
 */
export interface ShowModalActionConfig {
  modalId: string;
  title?: string;
  message?: string;
}

/**
 * Configuration for the CloseModal action
 */
export interface CloseModalActionConfig {
  modalId: string;
}

/**
 * Configuration for the Navigate action
 */
export interface NavigateActionConfig {
  url: string;                    // Can contain {{...}} references
  target?: '_self' | '_blank';    // default: _self
  queryParams?: Record<string, string>;
}

/**
 * Configuration for the RunJavaScript action
 */
export interface RunJavaScriptActionConfig {
  code: string;                   // JavaScript code to execute
  async?: boolean;                // Execute asynchronously
}

/**
 * Configuration for the CopyToClipboard action
 */
export interface CopyToClipboardActionConfig {
  text: string;                   // Can contain {{...}} references
  showNotification?: boolean;     // Show success notification
}

/**
 * Configuration for the DownloadFile action
 */
export interface DownloadFileActionConfig {
  url: string;                    // Can contain {{...}} references
  filename?: string;
}

/**
 * Configuration for the OpenUrl action
 */
export interface OpenUrlActionConfig {
  url: string;                    // Can contain {{...}} references
}

/**
 * Union type for all action configs
 */
/**
 * Run a workflow - the preferred path for everything that writes.
 *
 * The interface was missing from the union although `runWorkflow` has always
 * been the recommended action type: the editor therefore could not create one
 * without the type check complaining (see EventEditor).
 */
export interface RunWorkflowActionConfig {
  workflowName: string;
  /** Fixed values that travel along in addition to the event context. */
  payload?: Record<string, unknown>;
}

export type ActionConfig =
  | RunWorkflowActionConfig
  | RunQueryActionConfig
  | SetVariableActionConfig
  | SetComponentPropertyActionConfig
  | ShowNotificationActionConfig
  | ShowModalActionConfig
  | CloseModalActionConfig
  | NavigateActionConfig
  | RunJavaScriptActionConfig
  | CopyToClipboardActionConfig
  | DownloadFileActionConfig
  | OpenUrlActionConfig;

// ============================================================================
// Event Handler
// ============================================================================

/**
 * Event Handler Definition
 *
 * An event handler describes an action to be executed when a particular event
 * fires on a component.
 */
export interface EventHandler {
  id: string;                     // Unique ID
  eventName: string;              // e.g. 'onClick', 'onChange', 'onSubmit'
  actionType: EventActionType;
  config: ActionConfig;
  condition?: string;             // Optional condition ({{...}} expression)
  debounce?: number;              // Debounce in ms (default: 0)
  enabled?: boolean;              // Enable/disable handler (default: true)
  order?: number;                 // Execution order for chaining
}

// ============================================================================
// Event Context
// ============================================================================

/**
 * Event Context
 *
 * The context available during event execution.
 * Contains all the data needed for reference resolution.
 */
export interface EventContext {
  componentId: string;
  componentState: any;
  globalState: GlobalStateSnapshot;
  event?: any;                    // Original DOM event (optional)
  triggeredBy?: string;           // ID of component that triggered event
}

// ============================================================================
// Event Metadata
// ============================================================================

/**
 * Event Definition Metadata
 *
 * Defines the events available for a component type.
 * Used in ComponentModule.
 */
export interface EventDefinition {
  name: string;                   // Event name (e.g. 'onClick')
  displayName: string;            // Display name in UI (e.g. 'On Click')
  description?: string;           // Description for documentation
  parameters?: string[];          // Available parameters in event context
}

/**
 * Standard events for all components
 *
 * displayName stays English here: this is a module-level constant, so it is
 * built once at import time and would freeze whatever language was active
 * then. The editor translates it per render via t(`events.${name}`) and
 * falls back to this value, so switching language still moves the label.
 */
export const COMMON_EVENTS: EventDefinition[] = [
  {
    name: 'onMount',
    displayName: 'On Mount',
    description: 'Fired when component is mounted',
  },
  {
    name: 'onUnmount',
    displayName: 'On Unmount',
    description: 'Fired when component is unmounted',
  },
];

/**
 * Standard events for Buttons
 */
export const BUTTON_EVENTS: EventDefinition[] = [
  {
    name: 'onClick',
    displayName: 'On Click',
    description: 'Fired when button is clicked',
  },
  {
    name: 'onDoubleClick',
    displayName: 'On Double Click',
    description: 'Fired when button is double-clicked',
  },
];

/**
 * Standard events for Inputs
 */
export const INPUT_EVENTS: EventDefinition[] = [
  {
    name: 'onChange',
    displayName: 'On Change',
    description: 'Fired when input value changes',
    parameters: ['value'],
  },
  {
    name: 'onFocus',
    displayName: 'On Focus',
    description: 'Fired when input receives focus',
  },
  {
    name: 'onBlur',
    displayName: 'On Blur',
    description: 'Fired when input loses focus',
    parameters: ['value'],
  },
  {
    name: 'onEnter',
    displayName: 'On Enter',
    description: 'Fired when Enter key is pressed',
    parameters: ['value'],
  },
];

/**
 * Standard events for Forms
 */
export const FORM_EVENTS: EventDefinition[] = [
  {
    name: 'onSubmit',
    displayName: 'On Submit',
    description: 'Fired when form is submitted',
    parameters: ['values'],
  },
  {
    name: 'onValidationError',
    displayName: 'On Validation Error',
    description: 'Fired when form validation fails',
    parameters: ['errors'],
  },
  {
    name: 'onReset',
    displayName: 'On Reset',
    description: 'Fired when form is reset',
  },
];

// ============================================================================
// Event Execution Result
// ============================================================================

/**
 * Result of Event Execution
 */
export interface EventExecutionResult {
  success: boolean;
  actionType: EventActionType;
  result?: any;
  error?: Error;
  executionTime?: number;         // ms
}

/**
 * Result of Event Chain Execution
 */
export interface EventChainExecutionResult {
  success: boolean;
  results: EventExecutionResult[];
  totalTime: number;              // ms
  failedAt?: number;              // Index of failed action (if any)
}

/** The part of the App Builder store an action reads: its current state with the optional action functions. */
export interface ActionStore {
  getState(): Record<string, any>;
}
