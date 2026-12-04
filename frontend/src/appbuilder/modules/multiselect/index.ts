import { ListChecks } from 'lucide-react';
import React from 'react';
import { MultiSelectComponent } from './MultiSelectComponent';
import { MultiSelectProperties } from './MultiSelectProperties';
import { ComponentModule, INTERNAL_TITLE_FIELD } from '../registry';

export const MultiSelectModule: ComponentModule = {
  type: 'multiselect',
  icon: React.createElement(ListChecks, { size: 20 }),
  label: 'Multi-select',
  category: 'Input',

  render: (props) => React.createElement(MultiSelectComponent, props),
  renderProperties: (props) => React.createElement(MultiSelectProperties, props),
  sectionedProperties: true, contentField: INTERNAL_TITLE_FIELD,

  createNew: () => ({
    id: `multiselect-${Date.now()}`,
    type: 'multiselect',
    content: '',
    properties: {
      label: 'Multi-select',
      stateName: '',
      displayMode: 'list',
      size: '4',
      options: '[{"label":"Option A","value":"a"},{"label":"Option B","value":"b"}]',
      optionsQuery: '',
      labelField: 'label',
      valueField: 'value',
      defaultValue: '',
      required: false
    }
  })
};
