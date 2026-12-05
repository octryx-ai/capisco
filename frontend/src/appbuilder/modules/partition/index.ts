import { Columns } from 'lucide-react';
import React from 'react';
import { PartitionComponent } from './PartitionComponent';
import { HierarchyProperties } from '../hierarchy/HierarchyProperties';
import type { ComponentModule } from '../registry';

export const PartitionModule: ComponentModule = {
  type: 'partition',
  icon: React.createElement(Columns, { size: 20 }),
  label: 'Partition',
  category: 'Analytics', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(PartitionComponent, props),
  renderProperties: (props) => React.createElement(HierarchyProperties, { ...props, type: 'partition' }),

  createNew: () => ({
    id: `partition-${Date.now()}`,
    type: 'partition',
    content: 'Partition',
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
