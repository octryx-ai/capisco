/**
 * ShowNotification Action
 *
 * Shows a toast notification.
 * Uses a simple notification system.
 */

import type { ShowNotificationActionConfig } from '../types';
import type { ActionStore, EventContext } from '../types';
import { resolveString } from '../../utils/referenceResolver';

export async function showNotificationAction(
  config: ShowNotificationActionConfig,
  context: EventContext,
  store: ActionStore
): Promise<any> {
  const { message, type = 'info', duration = 3000 } = config;

  console.log(`[ShowNotificationAction] Showing ${type} notification: ${message}`);

  try {
    // Resolve message if it contains {{...}} references
    const resolvedMessage = resolveString(message, context.globalState);

    // Check if store has notification system
    if (store.getState().showNotification) {
      store.getState().showNotification({
        message: resolvedMessage,
        type,
        duration,
      });
    } else {
      // Fallback: Browser alert/console
      console.log(`[Notification ${type.toUpperCase()}] ${resolvedMessage}`);

      // Use browser notification API as fallback
      if (typeof window !== 'undefined') {
        // Simple toast implementation using DOM
        const notification = document.createElement('div');
        notification.style.cssText = `
          position: fixed;
          top: 20px;
          right: 20px;
          padding: 16px 24px;
          border-radius: 8px;
          color: white;
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 14px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
          z-index: 10000;
          animation: slideIn 0.3s ease-out;
          max-width: 400px;
        `;

        // Set background color based on type
        const colors = {
          success: '#10b981',
          error: '#c02f2f',
          warning: '#a2670f',
          info: '#3a6bbd',
        };
        notification.style.backgroundColor = colors[type] || colors.info;

        notification.textContent = resolvedMessage;

        // Add to DOM
        document.body.appendChild(notification);

        // Remove after duration
        setTimeout(() => {
          notification.style.animation = 'slideOut 0.3s ease-in';
          setTimeout(() => {
            document.body.removeChild(notification);
          }, 300);
        }, duration);

        // Add CSS animation
        if (!document.getElementById('notification-styles')) {
          const style = document.createElement('style');
          style.id = 'notification-styles';
          style.textContent = `
            @keyframes slideIn {
              from {
                transform: translateX(400px);
                opacity: 0;
              }
              to {
                transform: translateX(0);
                opacity: 1;
              }
            }
            @keyframes slideOut {
              from {
                transform: translateX(0);
                opacity: 1;
              }
              to {
                transform: translateX(400px);
                opacity: 0;
              }
            }
          `;
          document.head.appendChild(style);
        }
      }
    }

    console.log(`[ShowNotificationAction] Notification shown successfully`);

    return {
      success: true,
      message: resolvedMessage,
      type,
      duration,
    };
  } catch (error) {
    console.error(`[ShowNotificationAction] Failed to show notification:`, error);
    throw error;
  }
}
