import { useState } from 'react';

// The v2 key resets the legacy cache that held every section open.
const STORAGE_KEY = 'capisco.sidebar.collapsed.v2';

/** Collapsed rail sections, kept per browser as the viewer left them; untouched sections use the caller's default. */
export default function useCollapsedSections() {
  const [collapsedSections, setCollapsedSections] = useState(() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch { return {}; }
  });

  const isSectionCollapsed = (sectionId, defaultCollapsed = false) =>
    collapsedSections[sectionId] ?? defaultCollapsed;

  const toggleSection = (sectionId, defaultCollapsed = false) => {
    setCollapsedSections((prev) => {
      const next = { ...prev, [sectionId]: !(prev[sectionId] ?? defaultCollapsed) };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* private window: this visit only */ }
      return next;
    });
  };

  return { isSectionCollapsed, toggleSection };
}
