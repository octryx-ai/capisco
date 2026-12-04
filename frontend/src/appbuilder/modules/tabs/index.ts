import { PanelTop } from 'lucide-react';
import React from 'react';
import { TabsComponent } from './TabsComponent';
import { TabsProperties } from './TabsProperties';
import { ComponentModule, INTERNAL_TITLE_FIELD } from '../registry';

export const TabsModule: ComponentModule = {
  type: 'tabs',
  icon: React.createElement(PanelTop, { size: 20 }),
  label: 'Tabs',
  category: 'Navigation',

  render: (props) => React.createElement(TabsComponent, props),
  renderProperties: (props) => React.createElement(TabsProperties, props),
  sectionedProperties: true, contentField: INTERNAL_TITLE_FIELD,

  createNew: () => ({
    id: `tabs-${Date.now()}`,
    type: 'tabs',
    content: '',
    properties: {
      tabs: JSON.stringify(
        [
          { id: 'tab1', label: 'Overview', content: '<p>Tab 1 content</p>' },
          { id: 'tab2', label: 'Details', content: '<p>Tab 2 content</p>' }
        ],
        null,
        2
      ),
      variant: 'line',
      defaultTabId: '',
      eventName: 'appbuilder-tab-changed',
      contentIsHtml: 'true'
    }
  })
};
