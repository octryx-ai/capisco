import { FormInput } from 'lucide-react';
import React from 'react';
import { FormComponent } from './FormComponent';
import { FormProperties } from './FormProperties';
import { ComponentModule, WIDGET_TITLE_FIELD } from '../registry';

export const FormModule: ComponentModule = {
  type: 'form',
  icon: React.createElement(FormInput, { size: 20 }),
  label: 'Form',
  category: 'Input',

  render: (props) => React.createElement(FormComponent, props),
  renderProperties: (props) => React.createElement(FormProperties, props),
  sectionedProperties: true, contentField: WIDGET_TITLE_FIELD,

  createNew: () => ({
    id: `form-${Date.now()}`,
    type: 'form',
    content: 'New form',
    properties: {
      operation: 'INSERT',
      table: '',
      fields: '[]'
    }
  })
};
