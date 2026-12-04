import type { ContainerComponent } from '../../../types/component';
import { useState, useEffect, useMemo } from 'react';
import { isDarkMode } from '../../../utils/surface';
import { createGridTheme } from '../shared/gridTheme';

export function useTableGridTheme(component: ContainerComponent) {
  /**
   * The table brings its own look (the AG Grid theme) and knows nothing about
   * the application's dark mode. Without this coupling it stayed snow white
   * while everything around it turned dark.
   */
  const [dark, setDark] = useState(isDarkMode);
  useEffect(() => {
    const themeObserver = new MutationObserver(() => setDark(isDarkMode()));
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => themeObserver.disconnect();
  }, []);
  // The saved theme is the same supported choice offered in the Builder.
  return useMemo(
    () => createGridTheme(component.properties?.theme, dark, component.properties?.selectionTone),
    [component.properties?.theme, dark, component.properties?.selectionTone]
  );

}
