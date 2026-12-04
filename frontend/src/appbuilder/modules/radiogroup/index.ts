import { CircleDot } from 'lucide-react';
import React from 'react';
import { RadioGroupComponent } from './RadioGroupComponent';
import { RadioGroupProperties } from './RadioGroupProperties';
import { ComponentModule, INTERNAL_TITLE_FIELD } from '../registry';

export const RadioGroupModule: ComponentModule = {
  type: 'radiogroup',
  icon: React.createElement(CircleDot, { size: 20 }),
  label: 'Radio group',
  category: 'Input',

  render: (props) => React.createElement(RadioGroupComponent, props),
  renderProperties: (props) => React.createElement(RadioGroupProperties, props),
  sectionedProperties: true, contentField: INTERNAL_TITLE_FIELD,

  createNew: () => ({
    id: `radiogroup-${Date.now()}`,
    type: 'radiogroup',
    content: '',
    properties: {
      label: 'Radio group',
      stateName: '',
      orientation: 'vertical',
      options: '[{"label":"Option A","value":"a"},{"label":"Option B","value":"b"}]',
      optionsQuery: '',
      labelField: 'label',
      valueField: 'value',
      defaultValue: '',
      required: false
    }
  })
};
