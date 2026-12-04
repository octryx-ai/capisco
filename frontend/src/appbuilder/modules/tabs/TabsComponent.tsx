import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveAll, resolveAllHtml, resolveI18n } from '../../utils/textResolve';
import { sanitizeHtml } from '../../utils/safeHtml';

/**
 * Declarative tabs: a static tab list from JSON, content directly in the
 * layout. As distinct from 'dynamictabs' (which opens tabs at runtime via an
 * event and loads a query per tab) - this widget is purely a display and
 * structural element.
 */

interface TabDef {
  id: string;
  label: string;
  content?: string;
}

const parseTabs = (raw: any): TabDef[] => {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((tab: any) => tab && (tab.id || tab.label))
      .map((tab: any, index: number) => ({
        id: String(tab.id ?? `tab${index + 1}`),
        label: String(tab.label ?? tab.id ?? `Tab ${index + 1}`),
        content: tab.content !== undefined && tab.content !== null ? String(tab.content) : ''
      }));
  } catch {
    return [];
  }
};

const asBool = (value: any, fallback: boolean): boolean => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  return String(value).toLowerCase() === 'true';
};

const SAMPLE_TABS: TabDef[] = [
  { id: 'tab1', label: 'Overview', content: 'Sample content tab 1' },
  { id: 'tab2', label: 'Details', content: 'Sample content tab 2' }
];

export const TabsComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const props = component.properties || {};

  const configured = useMemo(() => parseTabs(props.tabs), [props.tabs]);
  const tabs = configured.length > 0 ? configured : editMode ? SAMPLE_TABS : [];

  const defaultTabId = props.defaultTabId ? String(props.defaultTabId) : '';
  const [activeId, setActiveId] = useState<string>('');

  // Align the active tab with the configuration (also after editor changes)
  useEffect(() => {
    if (tabs.length === 0) {
      setActiveId('');
      return;
    }
    setActiveId(prev => {
      if (prev && tabs.some(tab => tab.id === prev)) return prev;
      if (defaultTabId && tabs.some(tab => tab.id === defaultTabId)) return defaultTabId;
      return tabs[0].id;
    });
  }, [tabs, defaultTabId]);

  const activeTab = tabs.find(tab => tab.id === activeId) || tabs[0];
  const isPill = String(props.variant || 'line') === 'pill';
  const contentIsHtml = asBool(props.contentIsHtml, true);

  const selectTab = (tab: TabDef, index: number) => {
    setActiveId(tab.id);
    if (editMode) return;
    const eventName = String(props.eventName || 'appbuilder-tab-changed');
    document.dispatchEvent(
      new CustomEvent(eventName, {
        detail: {
          componentId: component.id,
          tabId: tab.id,
          label: resolveI18n(tab.label, t),
          index
        }
      })
    );
  };

  if (tabs.length === 0) {
    return (
      <div style={{ color: 'var(--apb-muted, #656c7a)', fontSize: '14px' }}>
        {editMode ? t('props.tabs.maintainTabsHint', { defaultValue: 'Tabs widget: maintain the tab list in the properties' }) : ''}
      </div>
    );
  }

  const tabButtonStyle = (isActive: boolean): React.CSSProperties =>
    isPill
      ? {
          padding: '4px 10px',
          border: '1px solid ' + (isActive ? 'var(--cs-accent)' : 'var(--apb-border-field)'),
          borderRadius: 'var(--apb-radius-sm)',
          backgroundColor: isActive ? 'var(--cs-accent)' : 'var(--apb-surface)',
          color: isActive ? 'var(--cs-on-accent, #fff)' : 'var(--apb-text)',
          fontSize: '12px',
          fontWeight: isActive ? 600 : 500,
          cursor: 'pointer'
        }
      : {
          padding: '7px 12px',
          border: 'none',
          borderBottom: '2px solid ' + (isActive ? 'var(--cs-accent)' : 'transparent'),
          backgroundColor: 'transparent',
          color: isActive ? 'var(--cs-accent)' : 'var(--apb-muted)',
          fontSize: '12px',
          fontWeight: isActive ? 600 : 500,
          cursor: 'pointer'
        };

  const body = resolveAll(resolveI18n(activeTab?.content, t));

  return (
    <div style={{ width: '100%' }}>
      <div
        role="tablist"
        className={isPill ? undefined : 'apb-section-tabs'}
        style={isPill ? {
          display: 'flex',
          flexWrap: 'wrap',
          gap: '6px',
          marginBottom: '10px'
        } : undefined}
      >
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={tab.id === activeTab?.id}
            onClick={() => selectTab(tab, index)}
            style={isPill ? tabButtonStyle(tab.id === activeTab?.id) : undefined}
          >
            {resolveI18n(tab.label, t) || tab.id}
          </button>
        ))}
      </div>
      <div style={{ fontSize: '14px', color: 'var(--apb-heading, #16181d)' }}>
        {contentIsHtml ? (
          <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(resolveAllHtml(resolveI18n(activeTab?.content, t))) }} />
        ) : (
          <div style={{ whiteSpace: 'pre-wrap' }}>{body}</div>
        )}
      </div>
    </div>
  );
};
