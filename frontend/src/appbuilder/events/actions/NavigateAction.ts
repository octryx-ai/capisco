/**
 * Navigate Action
 *
 * Navigates to a URL (internal or external).
 * Supports query parameters and target (_self/_blank).
 */

import type { NavigateActionConfig } from '../types';
import type { ActionStore, EventContext } from '../types';
import { resolveString, resolveObject } from '../../utils/referenceResolver';
import { appUrl } from '../../../basePath';
import { safeUrl } from '../../utils/safeHtml';

export async function navigateAction(
  config: NavigateActionConfig,
  context: EventContext,
  store: ActionStore
): Promise<any> {
  const { url, target = '_self', queryParams } = config;

  console.log(`[NavigateAction] Navigating to: ${url} (target: ${target})`);

  try {
    // Resolve URL if it contains {{...}} references
    const resolvedUrl = resolveString(url, context.globalState);

    // Resolve query params if present
    let finalUrl = resolvedUrl;
    if (queryParams && Object.keys(queryParams).length > 0) {
      const resolvedParams = resolveObject(queryParams, context.globalState);

      // Build query string
      const searchParams = new URLSearchParams();
      Object.entries(resolvedParams).forEach(([key, value]) => {
        if (value !== null && value !== undefined) {
          searchParams.append(key, String(value));
        }
      });

      const queryString = searchParams.toString();
      if (queryString) {
        const hashAt=resolvedUrl.indexOf('#');
        const path=hashAt<0?resolvedUrl:resolvedUrl.slice(0,hashAt);
        const hash=hashAt<0?'':resolvedUrl.slice(hashAt);
        const separator = path.includes('?') ? '&' : '?';
        finalUrl = `${path}${separator}${queryString}${hash}`;
      }
    }

    console.log(`[NavigateAction] Final URL: ${finalUrl}`);
    // The target may come from data: only http(s), mailto, tel or an address inside the application.
    if (safeUrl(finalUrl) === null) {
      throw new Error('navigate: only http(s), mailto, tel or relative addresses are allowed');
    }

    // Navigate
    if (target === '_blank') {
      // Open in new tab
      window.open(appUrl(finalUrl), '_blank', 'noopener,noreferrer');
    } else {
      // Navigate in current tab
      window.location.href = appUrl(finalUrl);
    }

    return {
      success: true,
      url: finalUrl,
      target,
    };
  } catch (error) {
    console.error(`[NavigateAction] Navigation failed:`, error);
    throw error;
  }
}
