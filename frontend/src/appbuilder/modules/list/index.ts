import { List } from 'lucide-react';
import React from 'react';
import { ListComponent } from './ListComponent';
import { ListProperties } from './ListProperties';
import { ComponentModule, WIDGET_TITLE_FIELD } from '../registry';

export const ListModule: ComponentModule = {
  type: 'list',
  icon: React.createElement(List, { size: 20 }),
  label: 'List',
  category: 'Data', sectionedProperties: true, contentField: { ...WIDGET_TITLE_FIELD, binding: true },

  render: (props) => React.createElement(ListComponent, props),
  renderProperties: (props) => React.createElement(ListProperties, props),

  createNew: () => ({
    id: `list-${Date.now()}`,
    type: 'list',
    content: '',
    properties: {
      // Empty means the rows come from a query. Whoever wants a mapping list
      // instead gets its entries without a data source (see ListComponent).
      mappingListId: '',
      queryName: '',
      query: '',
      titleTemplate: '',
      subtitleTemplate: '',
      valueTemplate: '',
      dataLimit: '100',
      showDividers: 'true'
    }
  })
};
