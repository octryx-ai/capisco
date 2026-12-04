import { MousePointerClick } from 'lucide-react';
import React from 'react';
import { ButtonGroupComponent } from './ButtonGroupComponent';
import { ButtonGroupProperties } from './ButtonGroupProperties';
import { ComponentModule, INTERNAL_TITLE_FIELD } from '../registry';

export const ButtonGroupModule: ComponentModule = {
  type: 'buttongroup',
  icon: React.createElement(MousePointerClick, { size: 20 }),
  label: 'Button group',
  category: 'Navigation',

  render: (props) => React.createElement(ButtonGroupComponent, props),
  renderProperties: (props) => React.createElement(ButtonGroupProperties, props),
  sectionedProperties: true, contentField: INTERNAL_TITLE_FIELD,

  createNew: () => ({
    id: `buttongroup-${Date.now()}`,
    type: 'buttongroup',
    content: '',
    properties: {
      buttons: JSON.stringify(
        [
          { id: 'btn1', label: 'Freigeben', action: 'approve', bgColor: '#1c7a52', textColor: '#ffffff' },
          { id: 'btn2', label: 'Reject', action: 'reject', bgColor: '#c02f2f', textColor: '#ffffff' }
        ],
        null,
        2
      ),
      eventName: 'appbuilder-button-action',
      align: 'left',
      gap: '8',
      size: 'md',
      fullWidth: 'false'
    }
  })
};
