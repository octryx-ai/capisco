import { useEffect } from 'react';

export const useStudioPageContext = (pageId: string | undefined) => {
  // Widgets (e.g. grid user settings) need the page id even when it is not passed down as a prop.
  useEffect(() => {
    const numeric = parseInt(String(pageId), 10);
    (window as any).appBuilderPageId = Number.isFinite(numeric) ? numeric : undefined;
    // The builder previews drafts: free SQL, allowed to whoever may edit the page (utils/registeredQuery).
    (window as any).appBuilderRegistered = false;
    return () => {
      (window as any).appBuilderPageId = undefined;
    };
  }, [pageId]);
};
