import { Sun } from 'lucide-react';
import React from 'react';
import { SunburstComponent } from './SunburstComponent';
import { HierarchyProperties } from '../hierarchy/HierarchyProperties';
import type { ComponentModule } from '../registry';

export const SunburstModule: ComponentModule = {
  type: 'sunburst',
  icon: React.createElement(Sun, { size: 20 }),
  label: 'Sunburst',
  category: 'Analytics', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(SunburstComponent, props),
  renderProperties: (props) => React.createElement(HierarchyProperties, { ...props, type: 'sunburst' }),

  createNew: () => ({
    id: `sunburst-${Date.now()}`,
    type: 'sunburst',
    content: 'Sunburst',
    properties: {
      query: '',
      levelFields: '',
      valueField: '',
      valueFormat: '',
      pointClick: '',
      exportMenu: 'true',
      colorScheme: 'stable',
      dataLimit: '5000'
    }
  })
};
