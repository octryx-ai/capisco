import { Type } from 'lucide-react';
import React from 'react';
import { InputComponent } from './InputComponent';
import { InputProperties } from './InputProperties';
import { ComponentModule, INTERNAL_TITLE_FIELD } from '../registry';

export const InputModule: ComponentModule = {
  type: 'input',
  icon: React.createElement(Type, { size: 20 }),
  label: 'Text field',
  category: 'Input',

  render: (props) => React.createElement(InputComponent, props),
  renderProperties: (props) => React.createElement(InputProperties, props),
  sectionedProperties: true, contentField: INTERNAL_TITLE_FIELD,

  createNew: () => ({
    id: `input-${Date.now()}`,
    type: 'input',
    content: '',
    properties: {
      label: 'Text field',
      inputType: 'text',
      stateName: '',
      defaultValue: '',
      placeholder: '',
      required: false
    }
  })
};
