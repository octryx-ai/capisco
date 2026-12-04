import { Network } from 'lucide-react';
import React from 'react';
import { TreeComponent } from './TreeComponent';
import { TreeProperties } from './TreeProperties';
import { ComponentModule, WIDGET_TITLE_FIELD } from '../registry';

export const TreeModule: ComponentModule = {
  type: 'tree',
  icon: React.createElement(Network, { size: 20 }),
  label: 'Tree',
  category: 'Data', sectionedProperties: true, contentField: WIDGET_TITLE_FIELD,

  render: (props) => React.createElement(TreeComponent, props),
  renderProperties: (props) => React.createElement(TreeProperties, props),

  createNew: () => ({
    id: `tree-${Date.now()}`,
    type: 'tree',
    content: '',
    properties: {
      queryName: '',
      query: '',
      idField: 'id',
      parentField: 'parent_id',
      labelField: '',
      initialDepth: '1',
      dataLimit: '100'
    }
  })
};
