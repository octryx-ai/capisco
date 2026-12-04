import { Rows } from 'lucide-react';
import React from 'react';
import { KeyValueComponent } from './KeyValueComponent';
import { KeyValueProperties } from './KeyValueProperties';
import { ComponentModule, WIDGET_TITLE_FIELD } from '../registry';

export const KeyValueModule: ComponentModule = {
  type: 'keyvalue',
  icon: React.createElement(Rows, { size: 20 }),
  label: 'Field/value table',
  category: 'Data', sectionedProperties: true, contentField: { ...WIDGET_TITLE_FIELD, binding: true },

  render: (props) => React.createElement(KeyValueComponent, props),
  renderProperties: (props) => React.createElement(KeyValueProperties, props),

  createNew: () => ({
    id: `keyvalue-${Date.now()}`,
    type: 'keyvalue',
    content: '',
    properties: {
      fields: '',
      labelWidth: '40%',
      dataLimit: '100',
      showEmpty: 'true',
      striped: 'true'
    }
  })
};
