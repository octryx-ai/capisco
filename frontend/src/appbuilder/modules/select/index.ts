import { ChevronDown } from 'lucide-react';
import React from 'react';
import { SelectComponent } from './SelectComponent';
import { SelectProperties } from './SelectProperties';
import { ComponentModule, INTERNAL_TITLE_FIELD } from '../registry';

export const SelectModule: ComponentModule = {
  type: 'select',
  icon: React.createElement(ChevronDown, { size: 20 }),
  label: 'Dropdown',
  category: 'Input',

  render: (props) => React.createElement(SelectComponent, props),
  renderProperties: (props) => React.createElement(SelectProperties, props),
  sectionedProperties: true, contentField: INTERNAL_TITLE_FIELD,

  createNew: () => ({
    id: `select-${Date.now()}`,
    type: 'select',
    content: '',
    properties: {
      label: 'Select',
      stateName: '',
      options: '[{"label":"Option A","value":"a"},{"label":"Option B","value":"b"}]',
      optionsQuery: '',
      labelField: 'label',
      valueField: 'value',
      defaultValue: '',
      required: false
    }
  })
};
