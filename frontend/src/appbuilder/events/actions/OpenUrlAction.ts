import { appUrl } from '../../../basePath';
/**
 * OpenUrl Action
 *
 * Opens a URL in a new tab.
 * A simple variant of Navigate with a fixed target="_blank".
 */

import type { OpenUrlActionConfig } from '../types';
import type { ActionStore, EventContext } from '../types';
import { resolveString } from '../../utils/referenceResolver';
import { safeUrl } from '../../utils/safeHtml';

export async function openUrlAction(
  config: OpenUrlActionConfig,
  context: EventContext,
  store: ActionStore
): Promise<any> {
  const { url } = config;

  console.log(`[OpenUrlAction] Opening URL in new tab: ${url}`);

  try {
    // Resolve URL if it contains {{...}} references
    const resolvedUrl = resolveString(url, context.globalState);

    console.log(`[OpenUrlAction] Resolved URL: ${resolvedUrl}`);
    if (safeUrl(resolvedUrl) === null) {
      throw new Error('openUrl: only http(s), mailto, tel or relative addresses are allowed');
    }

    // With 'noopener' the browser always returns null, even when the tab opened - every click was reported as
    // blocked. Open plainly and cut the link back to this page afterwards; null then really means blocked.
    const newWindow = window.open(appUrl(resolvedUrl), '_blank');
    if (newWindow) {
      try { newWindow.opener = null; } catch { /* a cross-origin window may refuse; it has no access either way */ }
    }

    if (!newWindow) {
      console.warn('[OpenUrlAction] Popup blocked by browser');
      throw new Error('Popup was blocked. Please allow popups for this site.');
    }

    return {
      success: true,
      url: resolvedUrl,
    };
  } catch (error) {
    console.error(`[OpenUrlAction] Failed to open URL:`, error);
    throw error;
  }
}
