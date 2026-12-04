import { LayoutGrid } from 'lucide-react'; // Changed from Tabs to LayoutGrid which exists in lucide-react
import React from 'react';
import { DynamicTabsComponent } from './components/DynamicTabsComponent';
import { DynamicTabsProperties } from './properties/DynamicTabsProperties'; // Ensure path is correct
import { ComponentModule } from '../registry';

export const DynamicTabsModule: ComponentModule = {
  type: 'dynamictabs',
  icon: React.createElement(LayoutGrid, { size: 20 }), // Using LayoutGrid icon instead
  label: 'Dynamic Tabs Menu',
  category: 'Navigation',
  contentField: {
    texts: t => ({
      label: t('props.dynamictabs.menuTitle', { defaultValue: 'Menu title' }),
      placeholder: t('props.dynamictabs.menuTitlePlaceholder', { defaultValue: 'Enter tab menu title' })
    })
  },

  render: props => React.createElement(DynamicTabsComponent, props),
  renderProperties: props => React.createElement(DynamicTabsProperties, props),
  sectionedProperties: true,

  createNew: () => ({
    id: `dynamictabs-${Date.now()}`,
    type: 'dynamictabs',
    content: 'Dynamic Tabs Menu',
    dataSource: '',
    properties: {
      query: 'SELECT * FROM table WHERE id_field = $tabParam',
      tabPrefix: 'Tab ',
      maxTabs: '10',
      defaultTabTitle: 'New Tab',
      rememberOpenTabs: 'true',
      allowCloseTabs: 'true',
      showAddButton: 'true',
      tabsStorageKey: 'dynamicTabs',
      listenToEvent: 'openNewTab',
      idParameter: 'id_key',
      nameParameter: 'name'
    }
  })
};
