import React, { useEffect } from 'react';

/** Tells the app shell (via an "appbuilder-presentation" event) when the page uses the workbench presentation. */
export const usePresentationBroadcast = (settings: Record<string, string>, resolvedThemeStyle: React.CSSProperties) => {
  useEffect(() => {
    const preset = settings.presentationPreset === 'workbench' ? 'workbench' : '';
    document.dispatchEvent(
      new CustomEvent('appbuilder-presentation', {
        detail: {
          preset,
          brand: preset ? settings.brandLabel || '' : '',
          primaryNavigation: preset ? settings.primaryNavigation || '[]' : '[]',
          themeStyle: preset ? resolvedThemeStyle : {}
        }
      })
    );
    return () => {
      document.dispatchEvent(new CustomEvent('appbuilder-presentation', { detail: { preset: '', brand: '' } }));
    };
  }, [settings.presentationPreset, settings.brandLabel, settings.primaryNavigation, resolvedThemeStyle]);
};
