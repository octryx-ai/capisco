import { Table2 } from 'lucide-react';
import React from 'react';
import { DelimitedTableComponent } from './DelimitedTableComponent';
import { DelimitedTableProperties } from './DelimitedTableProperties';
import { ComponentModule } from '../registry';

export const DelimitedTableModule: ComponentModule = {
  type: 'delimitedtable',
  icon: React.createElement(Table2, { size: 20 }),
  label: 'Value table',
  category: 'Data',

  render: (props) => React.createElement(DelimitedTableComponent, props),
  renderProperties: (props) => React.createElement(DelimitedTableProperties, props),
  sectionedProperties: true,

  createNew: () => ({
    id: `delimitedtable-${Date.now()}`,
    type: 'delimitedtable',
    content: 'Value table',
    properties: {
      value: '',
      lineSeparator: '|',
      fieldSeparator: ';',
      columns: '[]',
      listenTo: 'capiscoSelectedRow'
    }
  })
};
