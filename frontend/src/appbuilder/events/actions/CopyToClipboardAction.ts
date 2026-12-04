/**
 * CopyToClipboard Action
 *
 * Copies text to the clipboard.
 * Optionally shows a success notification.
 */
import { translate } from '../../utils/translate';

import type { CopyToClipboardActionConfig } from '../types';
import type { ActionStore, EventContext } from '../types';
import { resolveString } from '../../utils/referenceResolver';

export async function copyToClipboardAction(
  config: CopyToClipboardActionConfig,
  context: EventContext,
  store: ActionStore
): Promise<any> {
  const { text, showNotification = true } = config;

  console.log(`[CopyToClipboardAction] Copying to clipboard: ${text}`);

  try {
    // Resolve text if it contains {{...}} references
    const resolvedText = resolveString(text, context.globalState);

    // Use modern Clipboard API
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(resolvedText);
      console.log(`[CopyToClipboardAction] Text copied successfully`);
    } else {
      // Fallback for older browsers
      const textArea = document.createElement('textarea');
      textArea.value = resolvedText;
      textArea.style.position = 'fixed';
      textArea.style.top = '0';
      textArea.style.left = '0';
      textArea.style.opacity = '0';
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();

      try {
        const successful = document.execCommand('copy');
        if (!successful) {
          throw new Error('Copy command failed');
        }
        console.log(`[CopyToClipboardAction] Text copied successfully (fallback)`);
      } finally {
        document.body.removeChild(textArea);
      }
    }

    // Show notification if requested
    if (showNotification) {
      // Use store notification if available
      if (store.getState().showNotification) {
        store.getState().showNotification({
          message: translate('events.copiedToClipboard', 'Copied to clipboard'),
          type: 'success',
          duration: 2000,
        });
      } else {
        // Fallback: simple DOM notification
        const notification = document.createElement('div');
        notification.style.cssText = `
          position: fixed;
          top: 20px;
          right: 20px;
          padding: 12px 20px;
          border-radius: 6px;
          background-color: #10b981;
          color: white;
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 14px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
          z-index: 10000;
          animation: slideIn 0.3s ease-out;
        `;
        notification.textContent = `✓ ${translate('events.copiedToClipboard', 'Copied to clipboard')}`;
        document.body.appendChild(notification);

        setTimeout(() => {
          notification.style.animation = 'slideOut 0.3s ease-in';
          setTimeout(() => {
            document.body.removeChild(notification);
          }, 300);
        }, 2000);
      }
    }

    return {
      success: true,
      text: resolvedText,
      length: resolvedText.length,
    };
  } catch (error) {
    console.error(`[CopyToClipboardAction] Failed to copy to clipboard:`, error);
    throw error;
  }
}
