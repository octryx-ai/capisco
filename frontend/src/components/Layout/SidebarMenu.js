import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { AppIcon } from '../../appbuilder/utils/AppIcon';
import { menuContainsPath } from '../../hooks/useCurrentLocation';
import { NavItem, TranslatedText } from './SidebarNavItem';

const holdsActive = (node, activePath) =>
  !!node && ((Boolean(activePath) && node.path === activePath) || (node.children || []).some((child) => holdsActive(child, activePath)));

const renderMenuItem = (item, nav, level = 0) => {
  const { activePath, presentationPreset, sidebarOpen, isSectionCollapsed, toggleSection, onMenuClick } = nav;
  if (item.children && item.children.length > 0) {
    const itemId = `nested-${item.id}`;
    const isSubSection = item.type === 'section';
    const defaultCol = presentationPreset === 'workbench' && !holdsActive(item, activePath);
    const collapsed = isSectionCollapsed(itemId, defaultCol);

    return (
      <li key={item.id}>
        <button
          type="button"
          className="cs-item"
          aria-expanded={!collapsed}
          onClick={() => toggleSection(itemId, defaultCol)}
        >
          {!isSubSection && item.icon && <AppIcon icon={item.icon} fallback="Folder" size={15} />}
          {sidebarOpen && (
            <span><TranslatedText translationKey={item.translationKey} fallback={item.title} /></span>
          )}
          {sidebarOpen && (collapsed ? <ChevronRight size={13} className="cs-chev" /> : <ChevronDown size={13} className="cs-chev" />)}
        </button>
        {sidebarOpen && !collapsed && (
          <ul className="cs-children">
            {item.children.filter((child) => child.visible).map((child) => renderMenuItem(child, nav, level + 1))}
          </ul>
        )}
      </li>
    );
  }

  return (
    <NavItem
      key={item.id}
      icon={item.icon}
      title={item.title}
      translationKey={item.translationKey}
      to={item.path || '#'}
      active={!!item.path && item.path === activePath}
      sidebarOpen={sidebarOpen}
      onClick={() => onMenuClick(item.path?.substring(1) || '')}
    />
  );
};

/**
 * A menu tree as collapsible section groups; entries without a section get an "Other" group at the end.
 * `nav` carries the active path, preset, rail state, section collapse state and the click handler.
 */
const SidebarMenu = ({ items, collapseInactiveSections = false, collapseAllWhenNoActive = false, nav }) => {
  const { translate } = nav;
  if (!items || items.length === 0) return null;
  const { activePath, presentationPreset, sidebarOpen, isSectionCollapsed, toggleSection } = nav;
  const sections = items.filter((item) => item.type === 'section' && item.visible && (!item.parentId || item.parentId === null));
  const hasActiveSection = collapseInactiveSections && activePath
    ? sections.some((s) => menuContainsPath(s.children, activePath))
    : false;

  const looseItems = items.filter((item) => item.type !== 'section' && item.visible && item.path && !item.parentId);

  const hideSingleSectionHeader = presentationPreset !== 'workbench' && sections.length === 1 && looseItems.length === 0;
  const sectionGroups = sections.map((section, index) => {
    const containsActive = activePath ? menuContainsPath(section.children, activePath) : false;
    // A section holding the open page, or the only one, starts open - also in the workbench preset.
    const defaultCol = (holdsActive(section, activePath) || sections.length === 1)
      ? false
      : presentationPreset === 'workbench'
        ? true
        : collapseInactiveSections
          ? (hasActiveSection ? !containsActive : (collapseAllWhenNoActive ? true : index > 0))
          : false;
    const collapsed = hideSingleSectionHeader ? false : isSectionCollapsed(section.id, defaultCol);

    return (
      <div key={section.id} className="cs-nav-group">
        {!hideSingleSectionHeader && (
          <button
            type="button"
            className="cs-section"
            aria-expanded={!collapsed}
            onClick={() => toggleSection(section.id, defaultCol)}
          >
            <span><TranslatedText translationKey={section.translationKey} fallback={section.title} /></span>
            {sidebarOpen && (collapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />)}
          </button>
        )}
        {!collapsed && (
          <ul>
            {section.children && section.children.filter((item) => item.visible).map((item) => renderMenuItem(item, nav))}
          </ul>
        )}
      </div>
    );
  });

  if (looseItems.length === 0) return sectionGroups;
  return (
    <>
      {sectionGroups}
      <div className="cs-nav-group">
        <div className="cs-section" role="heading" aria-level={2}>
          <span>{translate('shell.otherEntries', 'Other')}</span>
        </div>
        <ul>{looseItems.map((item) => renderMenuItem(item, nav))}</ul>
      </div>
    </>
  );
};

export default SidebarMenu;
