import type React from 'react';
import { isHexColor, normalizeHex } from '../../appbuilder/utils/theme';

type ColorMode = 'light' | 'dark';

/** The shell tokens of the instance design (instanceDesign.ts INSTANCE_DEFAULTS) a workspace may replace. */
const SHELL_KEYS = ['headerBackground', 'headerText', 'sidebarBackground', 'sidebarText', 'shellBorder', 'navigationSurface', 'navigationHover', 'accent'];

/**
 * A workspace's own look (see the backend's WorkspaceTheme): accent, header and sidebar colours lay over the instance
 * design while the workspace is open, pageBackground reaches the pages, and mode "dark" gives it the dark shell.
 */
export type WorkspaceTheme = Record<string, string | undefined> & { mode?: 'light' | 'dark' };

export const WORKSPACE_THEME_KEYS = ['accent', 'pageBackground', ...SHELL_KEYS.filter(k => k !== 'accent')];

/** The instance design tokens a workspace theme replaces (light and dark twins), valid hex colours only. */
export const shellOverrides = (theme: WorkspaceTheme | null | undefined): Record<string, string> => {
  const out: Record<string, string> = {};
  if (!theme) return out;
  for (const key of SHELL_KEYS) {
    for (const name of [key, `${key}Dark`]) if (isHexColor(theme[name])) out[name] = normalizeHex(theme[name] as string);
  }
  return out;
};

/** The mode the shell is drawn in: a workspace that prefers dark keeps its dark shell in light mode too. */
export const shellMode = (theme: WorkspaceTheme | null | undefined, userMode: ColorMode): ColorMode => (theme?.mode === 'dark' ? 'dark' : userMode);

/** The page background a workspace gives its pages (light and dark): variables the canvas reads, and the shell's page in light mode. */
export const workspacePageStyle = (theme: WorkspaceTheme | null | undefined, userMode: ColorMode = 'light'): React.CSSProperties => {
  const style: Record<string, string> = {};
  if (theme && isHexColor(theme.pageBackground)) {
    style['--apb-workspace-page-bg'] = normalizeHex(theme.pageBackground as string);
    if (userMode === 'light') style['--cs-page'] = style['--apb-workspace-page-bg'];
  }
  if (theme && isHexColor(theme.pageBackgroundDark)) style['--apb-workspace-page-bg-dark'] = normalizeHex(theme.pageBackgroundDark as string);
  return style as React.CSSProperties;
};
