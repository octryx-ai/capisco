import { getUrlParams } from './tabUrlParams';
import { TabContent } from './TabContent';
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { translate } from '../../../utils/translate';
import { ComponentRenderProps } from '../../registry';
import { Plus, X } from 'lucide-react';
import { executeDataSourceQuery } from '../../../utils/dataSourceService';
import { sqlWithValues } from '../../../utils/registeredQuery';

// Define tab interface
interface Tab {
  id: string;
  title: string;
  paramValue: string;
  content?: React.ReactNode;
  isActive: boolean;
  data?: any;
  loading?: boolean;
  error?: string;
}

// Helper function to parse URL query parameters

// Helper function to format SQL parameter values properly
const formatSqlParameter = (value: string): string => {
  // If the value is numeric, don't add quotes
  if (/^-?\d+(\.\d+)?$/.test(value)) {
    return value;
  }

  // For string values, escape single quotes and wrap in quotes
  return `'${value.replace(/'/g, "''")}'`;
};

// Helper function to trigger row selection event
const triggerRowSelectedEvent = (data: any) => {
  if (!data) return;

  // Store data in global variable for ContentViewTable
  if (typeof window !== 'undefined') {
    (window as any).capiscoSelectedRow = data;

    // Dispatch a row-selected event like AG Grid does
    const event = new CustomEvent('row-selected', {
      detail: {
        data: data,
        node: {
          data: data
        }
      }
    });
    document.dispatchEvent(event);

    console.log('Dynamic Tabs: row-selected event dispatched with data:', data);
  }
};

export const DynamicTabsComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  // Extract properties
  const {
    tabPrefix = 'Tab ',
    maxTabs = '10',
    defaultTabTitle = 'New Tab',
    rememberOpenTabs = 'true',
    allowCloseTabs = 'true',
    showAddButton = 'true',
    tabsStorageKey = 'dynamicTabs',
    listenToEvent = 'openNewTab',
    idParameter = 'id_key',
    nameParameter = 'name',
    query = 'SELECT * FROM table WHERE id_field = $tabParam'
  } = component.properties || {};

  // State for tabs
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [initialUrlParamsProcessed, setInitialUrlParamsProcessed] = useState(false);

  // Parse maxTabs as number
  const maxTabsNum = parseInt(maxTabs, 10) || 10;

  // Function to load data for a tab
  const loadTabData = async (tab: Tab) => {
    if (editMode) return;

    // Skip if no data source is configured
    if (!component.dataSource) return;

    // Update the tab to show it's loading
    setTabs(prevTabs => prevTabs.map(t => (t.id === tab.id ? { ...t, loading: true, error: undefined } : t)));

    try {
      // Replace parameter in query with properly formatted value
      // In the viewer the server inserts the tab's value into the registered statement (utils/registeredQuery)
      const processedQuery = sqlWithValues(query, { tabParam: tab.paramValue }, () => query.replace('$tabParam', formatSqlParameter(tab.paramValue)));

      console.log('Executing query:', processedQuery);

      // Execute query
      const result = await executeDataSourceQuery(component.dataSource, processedQuery);

      // Update tab with data
      setTabs(prevTabs => prevTabs.map(t => (t.id === tab.id ? { ...t, data: result, loading: false, error: undefined } : t)));

      // Trigger row selected event with the first row of data
      if (result && result.data && result.data.length > 0) {
        triggerRowSelectedEvent(result.data[0]);
      }
    } catch (error) {
      console.error('Error loading tab data:', error);
      setTabs(prevTabs =>
        prevTabs.map(t =>
          t.id === tab.id
            ? { ...t, loading: false, error: error instanceof Error ? error.message : translate('props.dynamictabs.loadFailed', 'Failed to load data') }
            : t
        )
      );
    }
  };

  // Function to add a new tab
  const addTab = (paramValue: string, title?: string) => {
    // Check if we already have a tab with this parameter value
    const existingTabIndex = tabs.findIndex(tab => tab.paramValue === paramValue);

    if (existingTabIndex >= 0) {
      // Tab already exists, just activate it
      setActiveTabId(tabs[existingTabIndex].id);
      setTabs(
        tabs.map((tab, index) => ({
          ...tab,
          isActive: index === existingTabIndex
        }))
      );
      return;
    }

    // Check if we've reached the maximum number of tabs
    if (tabs.length >= maxTabsNum) {
      // Remove the oldest tab
      const newTabs = [...tabs];
      newTabs.shift();
      setTabs(newTabs);
    }

    // Generate a unique ID for the new tab
    const newTabId = `tab-${Date.now()}`;

    // Always use the parameter value as the tab title
    // This ensures tabs are named with their unique identifier
    const newTab: Tab = {
      id: newTabId,
      title: paramValue, // Use parameter value as the title
      paramValue,
      isActive: true,
      loading: false
    };

    // Deactivate all existing tabs and add the new one
    const updatedTabs = tabs.map(tab => ({
      ...tab,
      isActive: false
    }));
    updatedTabs.push(newTab);

    setTabs(updatedTabs);
    setActiveTabId(newTabId);

    // Store tabs in localStorage if rememberOpenTabs is enabled
    if (rememberOpenTabs === 'true') {
      const tabsForStorage = updatedTabs.map(({ id, title, paramValue, isActive }) => ({ id, title, paramValue, isActive }));
      localStorage.setItem(tabsStorageKey, JSON.stringify(tabsForStorage));
    }

    // Load data for the new tab
    loadTabData(newTab);
  };

  // Function to close a tab
  const closeTab = (tabId: string, event: React.MouseEvent) => {
    event.stopPropagation();

    // Find the tab index
    const tabIndex = tabs.findIndex(tab => tab.id === tabId);
    if (tabIndex === -1) return;

    // Create a new array without the closed tab
    const updatedTabs = tabs.filter(tab => tab.id !== tabId);

    // If we closed the active tab, activate another one
    if (tabs[tabIndex].isActive && updatedTabs.length > 0) {
      // Activate the tab to the left, or if it was the first tab, activate the new first tab
      const newActiveIndex = Math.min(tabIndex, updatedTabs.length - 1);
      updatedTabs[newActiveIndex].isActive = true;
      setActiveTabId(updatedTabs[newActiveIndex].id);
    }

    setTabs(updatedTabs);

    // Update localStorage
    if (rememberOpenTabs === 'true') {
      const tabsForStorage = updatedTabs.map(({ id, title, paramValue, isActive }) => ({ id, title, paramValue, isActive }));
      localStorage.setItem(tabsStorageKey, JSON.stringify(tabsForStorage));
    }
  };

  // Function to activate a tab
  const activateTab = (tabId: string) => {
    // Find the tab
    const tab = tabs.find(t => t.id === tabId);
    if (!tab) return;

    setActiveTabId(tabId);
    setTabs(
      tabs.map(tab => ({
        ...tab,
        isActive: tab.id === tabId
      }))
    );

    // Update localStorage
    if (rememberOpenTabs === 'true') {
      const tabsForStorage = tabs.map(t => ({
        id: t.id,
        title: t.title,
        paramValue: t.paramValue,
        isActive: t.id === tabId
      }));
      localStorage.setItem(tabsStorageKey, JSON.stringify(tabsForStorage));
    }

    // If the tab already has data, trigger the row-selected event
    if (tab.data && tab.data.data && tab.data.data.length > 0) {
      triggerRowSelectedEvent(tab.data.data[0]);
    }
    // Load data if not already loaded
    else if (!tab.data && !tab.loading && !editMode) {
      loadTabData(tab);
    }
  };

  // Parse URL parameters and open tabs on component mount
  useEffect(() => {
    if (editMode || initialUrlParamsProcessed) return;

    const urlParams = getUrlParams();
    console.log('URL parameters:', urlParams);

    // Check if we have the idParameter in the URL
    const paramValue = urlParams[idParameter];
    if (paramValue) {
      // Get the name parameter if available, otherwise use default
      const tabTitle = urlParams[nameParameter] || defaultTabTitle;

      // Open a tab with this parameter
      addTab(paramValue, tabTitle);

      // Update browser history to avoid reloading when going back
      const newUrl = new URL(window.location.href);
      newUrl.searchParams.delete(idParameter);
      newUrl.searchParams.delete(nameParameter);
      window.history.replaceState({}, document.title, newUrl.toString());
    }

    setInitialUrlParamsProcessed(true);
  }, [editMode, idParameter, nameParameter, defaultTabTitle, initialUrlParamsProcessed]);

  // Load saved tabs from localStorage on mount
  useEffect(() => {
    if (rememberOpenTabs === 'true') {
      const savedTabs = localStorage.getItem(tabsStorageKey);
      if (savedTabs) {
        try {
          const parsedTabs = JSON.parse(savedTabs) as Tab[];
          setTabs(parsedTabs);

          // Find the active tab
          const activeTab = parsedTabs.find(tab => tab.isActive);
          if (activeTab) {
            setActiveTabId(activeTab.id);

            // Load data for the active tab
            if (!editMode) {
              loadTabData(activeTab);
            }
          }
        } catch (error) {
          console.error('Error parsing saved tabs:', error);
        }
      }
    }
  }, [rememberOpenTabs, tabsStorageKey, editMode]);

  // Listen for the custom event to open a new tab
  useEffect(() => {
    const handleOpenNewTab = (event: CustomEvent) => {
      const detail = event.detail;
      if (detail) {
        const paramValue = detail[idParameter];
        const tabTitle = detail[nameParameter] || defaultTabTitle;

        if (paramValue) {
          addTab(paramValue, tabTitle);
        }
      }
    };

    // Add event listener
    document.addEventListener(listenToEvent, handleOpenNewTab as EventListener);

    // Clean up
    return () => {
      document.removeEventListener(listenToEvent, handleOpenNewTab as EventListener);
    };
  }, [listenToEvent, idParameter, nameParameter, defaultTabTitle, tabs]);

  // Create some demo tabs for edit mode
  useEffect(() => {
    if (editMode && tabs.length === 0) {
      setTabs([
        {
          id: 'demo-tab-1',
          title: `${tabPrefix}1`,
          paramValue: 'demo1',
          isActive: true,
          data: { demoData: true }
        },
        {
          id: 'demo-tab-2',
          title: `${tabPrefix}2`,
          paramValue: 'demo2',
          isActive: false
        }
      ]);
      setActiveTabId('demo-tab-1');
    }
  }, [editMode, tabPrefix]);

  // Add a new demo tab for edit mode
  const addDemoTab = () => {
    if (editMode) {
      const newTabNumber = tabs.length + 1;
      addTab(`demo${newTabNumber}`, `${tabPrefix}${newTabNumber}`);
    }
  };

  // Get the active tab
  const activeTab = tabs.find(tab => tab.id === activeTabId);

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Tab header */}
      <div
        className="apb-section-tabs"
        style={{
          flexWrap: 'nowrap',
          overflowX: 'auto',
          scrollbarWidth: 'thin',
          marginBottom: 0
        }}
      >
        {tabs.map(tab => (
          <div
            key={tab.id}
            onClick={() => activateTab(tab.id)}
            style={{
              padding: '10px 2px',
              color: tab.isActive ? 'var(--apb-heading, #16181d)' : 'var(--apb-muted, #656c7a)',
              borderBottom: tab.isActive ? '2px solid var(--cs-accent)' : '2px solid transparent',
              fontWeight: tab.isActive ? 600 : 500,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              whiteSpace: 'nowrap',
              flex: '0 0 auto',
              position: 'relative'
            }}
          >
            <span
              style={{
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                fontSize: '14px'
              }}
            >
              {tab.title}
            </span>

            {allowCloseTabs === 'true' && (
              <button
                onClick={e => closeTab(tab.id, e)}
                style={{
                  color: 'var(--apb-text, #4a5058)',
                  background: 'none',
                  border: 'none',
                  padding: '2px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: '50%',
                  opacity: 0.6
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>
        ))}

        {/* Add button */}
        {showAddButton === 'true' && tabs.length < maxTabsNum && (
          <div
            onClick={addDemoTab}
            style={{
              padding: '8px 12px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <Plus size={16} style={{ color: 'var(--apb-muted)' }} />
          </div>
        )}
      </div>

      {/* Tab content - simplified */}
      <div style={{ flex: 1, overflow: 'auto' }}>
        {tabs.length > 0 ? (
          activeTab ? (
            <div>
              {editMode ? (
                <div
                  style={{
                    padding: '16px',
                    backgroundColor: 'var(--apb-surface-sunken, #f9fafb)',
                    borderRadius: 'var(--apb-radius-sm)',
                    border: '1px dashed var(--apb-border, #e8e9ec)',
                    color: 'var(--apb-muted, #656c7a)',
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minHeight: '100px'
                  }}
                >
                  <div style={{ textAlign: 'center' }}>
                    {/* Simple placeholder in edit mode */}
                    <div style={{ fontSize: '14px', marginBottom: '8px' }}>{t('props.dynamictabs.tabContentArea', { defaultValue: 'Tab content area' })}</div>
                    <div style={{ fontSize: '12px', color: 'var(--apb-muted, #656c7a)' }}>
                      {t('props.dynamictabs.contentInPreview', { defaultValue: 'Content loads dynamically in preview mode' })}
                    </div>
                  </div>
                </div>
              ) : (
                <TabContent tab={activeTab} dataSource={component.dataSource} />
              )}
            </div>
          ) : (
            <div
              style={{
                padding: '16px',
                backgroundColor: 'var(--apb-surface-sunken, #f9fafb)',
                borderRadius: 'var(--apb-radius-sm)',
                border: '1px dashed var(--apb-border, #e8e9ec)',
                textAlign: 'center',
                color: 'var(--apb-muted, #656c7a)'
              }}
            >
              {t('props.dynamictabs.noActiveTab', { defaultValue: 'No active tab selected.' })}
            </div>
          )
        ) : (
          <div
            style={{
              padding: '16px',
              backgroundColor: 'var(--apb-surface-sunken, #f9fafb)',
              borderRadius: 'var(--apb-radius-sm)',
              border: '1px dashed var(--apb-border, #e8e9ec)',
              textAlign: 'center',
              color: 'var(--apb-muted, #656c7a)'
            }}
          >
            {editMode
              ? t('props.dynamictabs.demoTabs', { defaultValue: 'Demo tabs will appear here' })
              : t('props.dynamictabs.noTabsOpen', { defaultValue: 'No tabs are currently open.' })}
          </div>
        )}
      </div>
    </div>
  );
};

export type { Tab };
