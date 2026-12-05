import { LayoutGrid } from 'lucide-react';
import React from 'react';
import { TreemapComponent } from './TreemapComponent';
import { TreemapProperties } from './TreemapProperties';
import { ComponentModule } from '../registry';

export const TreemapModule: ComponentModule = {
  type: 'treemap',
  icon: React.createElement(LayoutGrid, { size: 20 }),
  label: 'Treemap',
  category: 'Analytics', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(TreemapComponent, props),
  renderProperties: (props) => React.createElement(TreemapProperties, props),

  createNew: () => ({
    id: `treemap-${Date.now()}`,
    type: 'treemap',
    content: 'Treemap',
    properties: {
      query: '',
      labelField: '',
      valueField: '',
      groupField: '',
      dataLimit: '100'
    }
  })
};
