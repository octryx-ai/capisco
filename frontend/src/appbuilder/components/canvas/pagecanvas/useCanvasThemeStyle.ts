import React, { useEffect, useMemo, useState } from 'react';
import { useActiveTheme, useSelectedTheme, parseThemeOverrides, resolveThemeTokens, themeStyle } from '../../../utils/theme';
import { forColorMode } from '../../../utils/themeDark';
import { detectVizMode } from '../../../viz/theme';
import { DARK } from '../../../utils/surface';

/** Follows the app's dark mode: Tailwind toggles the "dark" class on the root, which does not trigger a React render. */
const useDarkMode = () => {
  const [dark, setDark] = useState(() => detectVizMode() === 'dark');
  useEffect(() => {
    const themeObserver = new MutationObserver(() => setDark(detectVizMode() === 'dark'));
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => themeObserver.disconnect();
  }, []);
  return dark;
};

/** The page theme as CSS variables plus the canvas surface style (padding, background, dark-mode tile variables). */
export const useCanvasThemeStyle = (settings: Record<string, string>, editMode: boolean) => {
  const dark = useDarkMode();
  const activeTheme = useActiveTheme();
  const sharedTheme = useSelectedTheme(settings.themeId);
  // Themes are authored light; in dark mode the canvas gets their dark translation (utils/themeDark).
  const resolvedTokens = useMemo(
    () =>
      forColorMode(
        resolveThemeTokens(settings.presentationPreset, activeTheme, sharedTheme, parseThemeOverrides(settings.themeTokens)),
        dark ? 'dark' : 'light'
      ),
    [settings.presentationPreset, settings.themeTokens, activeTheme, sharedTheme, dark]
  );
  const resolvedThemeStyle = useMemo(() => themeStyle(resolvedTokens), [resolvedTokens]);
  const canvasStyle = useMemo(
    (): React.CSSProperties => ({
      // Configurable outer spacing (page settings); the default keeps real margins left and right.
      padding: (settings as any).canvasPadding?.trim() ? (settings as any).canvasPadding : editMode ? '24px' : '16px 24px',
      height: '100%',
      overflow: 'auto',
      // The surface follows dark mode, else tiles without their own colour show light text on white.
      // Same palette as the table (utils/surface): the page slightly darker than the tiles.
      backgroundColor: editMode
        ? 'transparent'
        : dark
          ? DARK.page
          : (settings as any).presentationPreset === 'workbench'
            ? '#f5f7fa'
            : 'var(--cs-page, #f5f6f8)',
      // Sticky regions cover what scrolls under them with the page background.
      ['--apb-sticky-bg' as any]: dark ? DARK.page : (settings as any).presentationPreset === 'workbench' ? '#f5f7fa' : 'var(--cs-page, #f5f6f8)',
      color: dark ? DARK.text : undefined,
      // Carry the tile variables along so components using var(--apb-text, ...) turn light by themselves.
      ...(dark
        ? {
            ['--apb-text' as any]: DARK.text,
            ['--apb-muted' as any]: DARK.textMuted,
            ['--apb-heading' as any]: DARK.text,
            ['--apb-surface' as any]: DARK.base,
            ['--apb-surface-sunken' as any]: DARK.page,
            ['--apb-surface-alt' as any]: DARK.raised,
            ['--apb-border' as any]: DARK.border
          }
        : {})
    }),
    [editMode, dark, (settings as any).canvasPadding, (settings as any).presentationPreset]
  );

  return { resolvedThemeStyle, canvasStyle };
};
