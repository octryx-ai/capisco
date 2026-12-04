import { useMemo } from 'react';
import { useAppBuilderStore } from '../store';
import { useActiveTheme, useSelectedTheme, parseThemeOverrides, resolveThemeTokens } from './theme';
import { forColorMode, useThemeColorMode } from './themeDark';
const EMPTY_SETTINGS: Record<string, string> = {};
/** Same resolved shared profile in editor, viewer and every consumer. */
export function usePagePresentation() {
  const settings = useAppBuilderStore(s => s.settings || EMPTY_SETTINGS);
  const active = useActiveTheme();
  const shared = useSelectedTheme(settings.themeId);
  // Themes are authored light; in dark mode every consumer gets their dark translation.
  const mode = useThemeColorMode();
  return useMemo(
    () => ({
      ...forColorMode(resolveThemeTokens(settings.presentationPreset, active, shared, parseThemeOverrides(settings.themeTokens)), mode),
      presentationLoading: !!settings.themeId && shared === null,
      colorMode: mode
    }),
    [settings.presentationPreset, settings.themeTokens, active, shared, mode]
  );
}
