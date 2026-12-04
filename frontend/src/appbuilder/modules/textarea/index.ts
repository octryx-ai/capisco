import { AlignLeft } from 'lucide-react';
import React from 'react';
import { TextareaComponent } from './TextareaComponent';
import { TextareaProperties } from './TextareaProperties';
import { ComponentModule, INTERNAL_TITLE_FIELD } from '../registry';

export const TextareaModule: ComponentModule = {
  type: 'textarea',
  icon: React.createElement(AlignLeft, { size: 20 }),
  label: 'Text area',
  category: 'Input',

  render: (props) => React.createElement(TextareaComponent, props),
  renderProperties: (props) => React.createElement(TextareaProperties, props),
  sectionedProperties: true, contentField: INTERNAL_TITLE_FIELD,

  createNew: () => ({
    id: `textarea-${Date.now()}`,
    type: 'textarea',
    content: '',
    properties: {
      label: 'Text area',
      stateName: '',
      defaultValue: '',
      rows: '4',
      showCounter: false,
      required: false
    }
  })
};
