import { useEffect, useState } from 'react';

/** Tracks the active tab per tabbed section and keeps it in sync with the canvas via window events. */
export const useOutlineSectionTabs = () => {
  const [activeTabs, setActiveTabs] = useState<Record<string, string>>({});

  useEffect(() => {
    const onActiveTab = (event: Event) => {
      const detail = (event as CustomEvent<{ containerId?: string; tabId?: string }>).detail;
      if (detail?.containerId && detail.tabId) {
        setActiveTabs((prev) => (prev[detail.containerId!] === detail.tabId ? prev : { ...prev, [detail.containerId!]: detail.tabId! }));
      }
    };
    window.addEventListener('apb-active-section-tab', onActiveTab);
    return () => window.removeEventListener('apb-active-section-tab', onActiveTab);
  }, []);

  const activateSectionTab = (containerId: string, tabId: string) => {
    setActiveTabs((prev) => ({ ...prev, [containerId]: tabId }));
    window.dispatchEvent(new CustomEvent('apb-select-section-tab', { detail: { containerId, tabId } }));
  };

  return { activeTabs, activateSectionTab };
};
