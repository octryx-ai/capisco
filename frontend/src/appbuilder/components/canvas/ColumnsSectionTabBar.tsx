import React from 'react';
import { useTranslation } from 'react-i18next';
import { resolveI18n } from '../../utils/textResolve';
import type { SectionTab } from './sectionTabs';

interface ColumnsSectionTabBarProps {
  containerId: string;
  tabs: SectionTab[];
  activeSection: string;
  sectionsMode: boolean;
  sticky: boolean;
  areaMode: boolean;
  style?: React.CSSProperties;
  barRef: (el: HTMLElement | null) => void;
  onSelectTab: (id: string) => void;
  scrollToSection: (id: string) => void;
}

/** Index of the tab an arrow, Home or End key moves to, or null for any other key. */
const keyTarget = (key: string, index: number, count: number): number | null => {
  const offset = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
  if (!offset && key !== 'Home' && key !== 'End') return null;
  return key === 'Home' ? 0 : key === 'End' ? count - 1 : (index + offset + count) % count;
};

/** The tab bar of a columns container: a tablist in "tabs" mode, a scroll-spy nav of anchors in "sections" mode. */
export const ColumnsSectionTabBar: React.FC<ColumnsSectionTabBarProps> = ({
  containerId,
  tabs,
  activeSection,
  sectionsMode,
  sticky,
  areaMode,
  style,
  barRef,
  onSelectTab,
  scrollToSection
}) => {
  const { t } = useTranslation();
  const modifiers = `${sticky ? ' apb-section-tabs--sticky' : ''}${areaMode ? ' apb-section-tabs--area' : ''}`;
  if (!sectionsMode) {
    return (
      <div ref={barRef} className={`apb-section-tabs${modifiers}`} role="tablist" aria-label={t('workbench.sectionTabs')} style={style}>
        {tabs.map((tab, index) => (
          <button
            type="button"
            role="tab"
            key={tab.id}
            id={`${containerId}-tab-${index}`}
            aria-selected={activeSection === tab.id}
            aria-controls={`${containerId}-section`}
            tabIndex={activeSection === tab.id ? 0 : -1}
            onClick={() => onSelectTab(tab.id)}
            onKeyDown={event => {
              const next = keyTarget(event.key, index, tabs.length);
              if (next === null) return;
              event.preventDefault();
              onSelectTab(tabs[next].id);
              document.getElementById(`${containerId}-tab-${next}`)?.focus();
            }}
          >
            {resolveI18n(tab.label, t)}
          </button>
        ))}
      </div>
    );
  }
  return (
    <nav ref={barRef} className={`apb-section-tabs apb-section-tabs--sections${modifiers}`} aria-label={t('workbench.sectionTabs')} style={style}>
      {tabs.map((tab, index) => (
        <a
          key={tab.id}
          id={`${containerId}-tab-${index}`}
          href={`#${tab.id}`}
          aria-controls={`${containerId}-section-${tab.id}`}
          aria-current={activeSection === tab.id ? 'location' : undefined}
          onClick={event => {
            event.stopPropagation();
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
            event.preventDefault();
            scrollToSection(tab.id);
          }}
          onKeyDown={event => {
            const next = keyTarget(event.key, index, tabs.length);
            if (next === null) return;
            event.preventDefault();
            document.getElementById(`${containerId}-tab-${next}`)?.focus();
            scrollToSection(tabs[next].id);
          }}
        >
          {resolveI18n(tab.label, t)}
        </a>
      ))}
    </nav>
  );
};
