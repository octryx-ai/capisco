import { ToggleLeft } from 'lucide-react';
import React from 'react';
import { SwitchComponent } from './SwitchComponent';
import { SwitchProperties } from './SwitchProperties';
import { ComponentModule, INTERNAL_TITLE_FIELD } from '../registry';

export const SwitchModule: ComponentModule = {
  type: 'switch',
  icon: React.createElement(ToggleLeft, { size: 20 }),
  label: 'Toggle',
  category: 'Input',

  render: (props) => React.createElement(SwitchComponent, props),
  renderProperties: (props) => React.createElement(SwitchProperties, props),
  sectionedProperties: true, contentField: INTERNAL_TITLE_FIELD,

  createNew: () => ({
    id: `switch-${Date.now()}`,
    type: 'switch',
    content: '',
    properties: {
      label: 'Toggle',
      stateName: '',
      onLabel: 'On',
      offLabel: 'Off',
      valueFormat: 'boolean',
      defaultValue: false,
      required: false
    }
  })
};
