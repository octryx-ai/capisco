import { CheckSquare } from 'lucide-react';
import React from 'react';
import { CheckboxComponent } from './CheckboxComponent';
import { CheckboxProperties } from './CheckboxProperties';
import { ComponentModule, INTERNAL_TITLE_FIELD } from '../registry';

export const CheckboxModule: ComponentModule = {
  type: 'checkbox',
  icon: React.createElement(CheckSquare, { size: 20 }),
  label: 'Checkbox',
  category: 'Input',

  render: (props) => React.createElement(CheckboxComponent, props),
  renderProperties: (props) => React.createElement(CheckboxProperties, props),
  sectionedProperties: true, contentField: INTERNAL_TITLE_FIELD,

  createNew: () => ({
    id: `checkbox-${Date.now()}`,
    type: 'checkbox',
    content: '',
    properties: {
      label: 'Checkbox',
      stateName: '',
      valueFormat: 'boolean',
      defaultValue: false,
      required: false
    }
  })
};
