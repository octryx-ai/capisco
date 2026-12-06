import { isHexColor, normalizeHex, type ThemeTokens } from '../../../utils/theme';
import { DARK } from '../../../utils/surface';

/**
 * The canvas background of a published page: a background the page (or its shared theme) sets itself, else the open
 * workspace's page background, else the presentation preset's default. The preset never hides the workspace's colour.
 */
export const pageBackground = (opts: { dark: boolean; workbench: boolean; own?: string | null }): string => {
  if (opts.dark) return `var(--apb-workspace-page-bg-dark, ${DARK.page})`;
  if (isHexColor(opts.own)) return normalizeHex(opts.own!);
  return `var(--apb-workspace-page-bg, ${opts.workbench ? '#f5f7fa' : 'var(--cs-page, #f5f6f8)'})`;
};

/** The page's own background token: from its overrides first, then from the shared theme it picked. */
export const ownPageBackground = (overrides: Partial<ThemeTokens> | null, shared: Partial<ThemeTokens> | null): string | null =>
  (isHexColor(overrides?.pageBackground) ? overrides!.pageBackground! : isHexColor(shared?.pageBackground) ? shared!.pageBackground! : null);
