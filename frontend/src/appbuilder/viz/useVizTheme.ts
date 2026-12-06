import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { detectVizMode, getVizTheme, VizMode, VizTheme } from './theme';
import { parseChartPalette } from '../utils/theme';
import {usePagePresentation} from '../utils/usePagePresentation';
import { paletteTheme } from './widgetPalette';

/**
 * The current chart theme, following the light/dark switch by observing the "dark" class on <html>; dark is its own
 * validated grading, not an inversion. A chartPalette token of the active App Builder theme replaces only the
 * categorical series colours.
 */
/**
 * A surface that is always light (a report's paper sheet) or carries its own series colours (a report design's
 * chart palette) overrides the application's mode and palette for the charts on it.
 */
export const VizThemeOverrideContext = createContext<{ mode?: VizMode; categorical?: string[] } | null>(null);

/** `palette`: the widget's own palette property (see widgetPalette); absent = the page's theme. */
export const useVizTheme = (palette?: unknown): VizTheme => {
  const [appMode, setMode] = useState<VizMode>(() => detectVizMode());
  const override = useContext(VizThemeOverrideContext);
  const mode = override?.mode ?? appMode;
  const activeTokens = usePagePresentation();

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const target = document.documentElement;
    const observer = new MutationObserver(() => {
      const next = detectVizMode();
      setMode((prev) => (prev === next ? prev : next));
    });
    observer.observe(target, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  return useMemo(() => {
    const base = getVizTheme(mode);
    const pagePalette = override?.categorical?.length ? override.categorical : parseChartPalette(activeTokens?.chartPalette);
    return paletteTheme(pagePalette.length > 0 ? { ...base, categorical: pagePalette } : base, palette);
  }, [mode, activeTokens, override, palette]);
};

export default useVizTheme;
