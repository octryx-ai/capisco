import { Workflow } from 'lucide-react';
import React from 'react';
import { SankeyComponent } from './SankeyComponent';
import { SankeyProperties } from './SankeyProperties';
import { ComponentModule } from '../registry';

export const SankeyModule: ComponentModule = {
  type: 'sankey',
  icon: React.createElement(Workflow, { size: 20 }),
  label: 'Flow diagram',
  category: 'Data', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(SankeyComponent, props),
  renderProperties: (props) => React.createElement(SankeyProperties, props),

  createNew: () => ({
    id: `sankey-${Date.now()}`,
    type: 'sankey',
    content: 'Flow diagram',
    properties: {
      query: '',
      sourceField: '',
      targetField: '',
      valueField: '',
      dataLimit: '1000'
    }
  })
};
