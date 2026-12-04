/**
 * Event Manager
 *
 * Core event execution engine for the AppBuilder.
 * Manages event handler execution, action execution and event chaining.
 */

import type { EventHandler, EventContext, EventExecutionResult, EventChainExecutionResult } from './types';
import { debugLog } from '../utils/debugLog';
import { translate } from '../utils/translate';
import { appUrl } from '../../basePath';
import { endServerSession } from '../../utils/serverLogout';
import { inAppPath } from '../utils/safeHtml';

/**
 * Event Manager Class
 *
 * Singleton for event execution.
 */
class EventManager {
  private static instance: EventManager;
  private store: any = null; // Store instance (set via setStore)

  private constructor() {}

  /**
   * Get singleton instance
   */
  public static getInstance(): EventManager {
    if (!EventManager.instance) {
      EventManager.instance = new EventManager();
    }
    return EventManager.instance;
  }

  /**
   * Set store instance (must be called before using EventManager)
   */
  public setStore(store: any): void {
    this.store = store;
    console.log('[EventManager] Store instance set');
  }

  /**
   * Get store instance
   */
  private getStore(): any {
    if (!this.store) {
      throw new Error('[EventManager] Store not initialized. Call setStore() first.');
    }
    return this.store;
  }

  /**
   * Execute all event handlers for a given event
   *
   * @param componentId - ID of component that fired the event
   * @param eventName - Name of event (e.g. 'onClick')
   * @param context - Event context with global state
   * @param handlers - Event handlers to execute
   * @returns Promise<EventChainExecutionResult>
   */
  public async executeEvent(
    componentId: string,
    eventName: string,
    context: EventContext,
    handlers: EventHandler[]
  ): Promise<EventChainExecutionResult> {
    const startTime = performance.now();

    // Filter enabled handlers for this event
    const activeHandlers = handlers
      .filter((handler) => handler.eventName === eventName)
      .filter((handler) => handler.enabled !== false)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    if (activeHandlers.length === 0) {
      return {
        success: true,
        results: [],
        totalTime: performance.now() - startTime,
      };
    }

    console.log(`[EventManager] Executing ${activeHandlers.length} handlers for ${eventName} on ${componentId}`);

    const results: EventExecutionResult[] = [];
    let failedAt: number | undefined;

    // Execute handlers sequentially
    for (let i = 0; i < activeHandlers.length; i++) {
      const handler = activeHandlers[i];

      try {
        // Check condition (if present)
        if (handler.condition) {
          const conditionMet = await this.evaluateCondition(handler.condition, context);
          if (!conditionMet) {
            console.log(`[EventManager] Condition not met for handler ${handler.id}, skipping`);
            continue;
          }
        }

        // Apply debounce (if present)
        if (handler.debounce && handler.debounce > 0) {
          await this.sleep(handler.debounce);
        }

        // Execute action
        const __startedAt = performance.now();
        const result = await this.executeAction(handler, context);
        results.push(result);

        // Stop on error
        if (!result.success) {
          failedAt = i;
          debugLog('error', 'event', `${eventName} → ${handler.actionType}`,
            result.error
              ? String((result.error as any)?.message ?? result.error)
              : translate('editor.actionFailed', 'The action failed'));
          console.error(`[EventManager] Handler ${handler.id} failed:`, result.error);
          break;
        }
        debugLog('info', 'event', `${eventName} → ${handler.actionType}`,
          translate('editor.componentN', 'Component {{id}}', { id: componentId }),
          Math.round(performance.now() - __startedAt));
      } catch (error) {
        debugLog('error', 'event', `${eventName} → ${handler.actionType}`,
          error instanceof Error ? error.message : String(error));
        console.error(`[EventManager] Error executing handler ${handler.id}:`, error);
        results.push({
          success: false,
          actionType: handler.actionType,
          error: error as Error,
        });
        failedAt = i;
        break;
      }
    }

    const totalTime = performance.now() - startTime;

    return {
      success: failedAt === undefined,
      results,
      totalTime,
      failedAt,
    };
  }

  /**
   * Execute a single action
   *
   * @param handler - Event handler to execute
   * @param context - Event context
   * @returns Promise<EventExecutionResult>
   */
  public async executeAction(
    handler: EventHandler,
    context: EventContext
  ): Promise<EventExecutionResult> {
    const startTime = performance.now();

    console.log(`[EventManager] Executing action: ${handler.actionType}`, handler.config);

    // Resolve {{...}} bindings in the action configuration
    // (selection/queries/params/user/vars) - this is what makes navigate
    // targets such as /appbuilder/5/view?id={{selection.id}} work
    try {
      const { getBindingContextSnapshot, resolveActionConfig } = await import('../utils/binding');
      handler = { ...handler, config: resolveActionConfig(handler, getBindingContextSnapshot()) };
    } catch (bindingError) {
      console.warn('[EventManager] Binding resolution failed, using raw config', bindingError);
    }

    try {
      let result: any;

      switch (handler.actionType) {
        case 'runWorkflow':
          result = await this.runWorkflowAction(handler.config, context);
          break;

        case 'runQuery':
          result = await this.runQueryAction(handler.config, context);
          break;

        case 'setVariable':
          result = await this.setVariableAction(handler.config, context);
          break;

        case 'setComponentProperty':
          result = await this.setComponentPropertyAction(handler.config, context);
          break;

        case 'showNotification':
          result = await this.showNotificationAction(handler.config, context);
          break;

        case 'showModal':
          result = await this.showModalAction(handler.config, context);
          break;

        case 'closeModal':
          result = await this.closeModalAction(handler.config, context);
          break;

        case 'showDrawer':
          result = await this.showDrawerAction(handler.config);
          break;

        case 'closeDrawer':
          result = await this.closeDrawerAction(handler.config);
          break;

        case 'navigate':
          result = await this.navigateAction(handler.config, context);
          break;

        case 'logout':
          result = await this.logoutAction(handler.config, context);
          break;

        case 'runJavaScript':
          result = await this.runJavaScriptAction(handler.config, context);
          break;

        case 'copyToClipboard':
          result = await this.copyToClipboardAction(handler.config, context);
          break;

        case 'downloadFile':
          result = await this.downloadFileAction(handler.config, context);
          break;

        case 'openUrl':
          result = await this.openUrlAction(handler.config, context);
          break;

        default:
          throw new Error(`Unknown action type: ${handler.actionType}`);
      }

      const executionTime = performance.now() - startTime;

      return {
        success: true,
        actionType: handler.actionType,
        result,
        executionTime,
      };
    } catch (error) {
      return {
        success: false,
        actionType: handler.actionType,
        error: error as Error,
        executionTime: performance.now() - startTime,
      };
    }
  }

  // ==========================================================================
  // Action implementations
  // ==========================================================================

  /**
   * The preferred event action: starts a backend workflow. The payload is
   * extended with the event context (component, event name, selection).
   */
  private async runWorkflowAction(config: any, context: EventContext): Promise<any> {
    const workflowName = String(config?.workflowName || '').trim();
    if (!workflowName) {
      throw new Error('runWorkflow: workflowName missing');
    }
    const { getBackendUrl, getAuthHeaders } = await import('../utils/backend');
    const WorkflowService = (await import('../../services/WorkflowService')).default;
    const service = new WorkflowService(
      () => getBackendUrl(),
      () => getAuthHeaders()
    );
    let user: any = {};
    try {
      user = JSON.parse(localStorage.getItem('user_data') || '{}');
    } catch { /* continue without user context */ }
    const payload = {
      ...(config?.payload && typeof config.payload === 'object' ? config.payload : {}),
      __event: {
        componentId: context.componentId,
        selection: (window as any).capiscoSelectedRow || null
      }
    };
    return service.executeWorkflow(workflowName, payload, { user });
  }

  private async runQueryAction(config: any, context: EventContext): Promise<any> {
    // Runs a named page query through the store (pageQuerySlice)
    const store = this.getStore();
    const state = store.getState();
    const queryName = config?.queryId || config?.queryName || config?.name;
    if (!queryName) {
      throw new Error('runQuery: queryId/queryName is required');
    }
    if (typeof state.runPageQuery !== 'function') {
      throw new Error('runQuery: page query store is not available');
    }
    return state.runPageQuery(String(queryName), { force: true });
  }

  private async setVariableAction(config: any, context: EventContext): Promise<any> {
    const { setVariableAction } = await import('./actions/SetVariableAction');
    return setVariableAction(config, context, this.getStore());
  }

  private async setComponentPropertyAction(config: any, context: EventContext): Promise<any> {
    const { setComponentPropertyAction } = await import('./actions/SetComponentPropertyAction');
    return setComponentPropertyAction(config, context, this.getStore());
  }

  private async showNotificationAction(config: any, context: EventContext): Promise<any> {
    const { showNotificationAction } = await import('./actions/ShowNotificationAction');
    return showNotificationAction(config, context, this.getStore());
  }

  private async showModalAction(config: any, context: EventContext): Promise<any> {
    // Modal components listen to appbuilder-open-modal (detail.target = component id)
    const target = config?.modalId || config?.target;
    document.dispatchEvent(new CustomEvent('appbuilder-open-modal', {
      detail: { target, data: config?.data }
    }));
    return { opened: target || 'all' };
  }

  private async closeModalAction(config: any, context: EventContext): Promise<any> {
    const target = config?.modalId || config?.target;
    document.dispatchEvent(new CustomEvent('appbuilder-close-modal', {
      detail: { target }
    }));
    return { closed: target || 'all' };
  }

  /** Opens a drawer container (Container.presentation 'drawer') by its id. */
  private async showDrawerAction(config: any): Promise<any> {
    const target = String(config?.drawerId || config?.target || '').trim();
    if (!target) {
      throw new Error('showDrawer: drawerId is required');
    }
    const { openDrawer } = await import('../utils/drawerContext');
    openDrawer(target, config?.data && typeof config.data === 'object' ? config.data : undefined);
    return { opened: target };
  }

  /** Closes a drawer container; without drawerId every open drawer. */
  private async closeDrawerAction(config: any): Promise<any> {
    const target = String(config?.drawerId || config?.target || '').trim();
    const { closeDrawer } = await import('../utils/drawerContext');
    closeDrawer(target || undefined);
    return { closed: target || 'all' };
  }

  private async navigateAction(config: any, context: EventContext): Promise<any> {
    const { navigateAction } = await import('./actions/NavigateAction');
    return navigateAction(config, context, this.getStore());
  }

  private async logoutAction(config: any, context: EventContext): Promise<any> {
    // Same behaviour as the AuthContext logout: end the session on the server, clear the browser, go to login.
    await endServerSession();
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user_data');
    // Only a path inside the application: a page setting must not send the user to another site.
    window.location.href = appUrl(inAppPath(config?.redirectTo, '/login'));
    return { loggedOut: true };
  }

  private async runJavaScriptAction(config: any, context: EventContext): Promise<any> {
    // Runs configured JavaScript with `context` (event data) and `store` (the App Builder store) as arguments. Only
    // page editors can configure it.
    const code = config?.code || config?.script;
    if (!code || typeof code !== 'string') {
      throw new Error('runJavaScript: code is required');
    }
     
    const fn = new Function('context', 'store', `"use strict";\n${code}`);
    return fn(context, this.getStore());
  }

  private async copyToClipboardAction(config: any, context: EventContext): Promise<any> {
    const { copyToClipboardAction } = await import('./actions/CopyToClipboardAction');
    return copyToClipboardAction(config, context, this.getStore());
  }

  private async downloadFileAction(config: any, context: EventContext): Promise<any> {
    const url = config?.url;
    if (!url) {
      throw new Error('downloadFile: url is required');
    }
    const fileName = config?.fileName || url.split('/').pop() || 'download';
    // Relative URLs go through the backend including the auth token; absolute ones directly
    const isRelative = !/^https?:\/\//i.test(url);
    const backendUrl = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8081';
    const finalUrl = isRelative ? `${backendUrl}${url.startsWith('/') ? url : `/${url}`}` : url;
    const headers: Record<string, string> = {};
    if (isRelative) {
      headers['Authorization'] = localStorage.getItem('auth_token') || '';
    }
    const response = await fetch(finalUrl, { headers });
    if (!response.ok) {
      throw new Error(`downloadFile: request failed with status ${response.status}`);
    }
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(objectUrl);
    return { downloaded: fileName };
  }

  private async openUrlAction(config: any, context: EventContext): Promise<any> {
    const { openUrlAction } = await import('./actions/OpenUrlAction');
    return openUrlAction(config, context, this.getStore());
  }

  // ==========================================================================
  // Utility Functions
  // ==========================================================================

  /**
   * Evaluate condition expression
   *
   * @param condition - Condition string (e.g. '{{component.value > 0}}')
   * @param context - Event context
   * @returns Promise<boolean>
   */
  private async evaluateCondition(condition: string, context: EventContext): Promise<boolean> {
    const { evaluateCondition } = await import('../utils/referenceResolver');
    return evaluateCondition(condition, context.globalState);
  }

  /**
   * Sleep utility
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// Export singleton instance
export default EventManager.getInstance();
