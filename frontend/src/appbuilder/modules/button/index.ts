import { Square } from 'lucide-react';
import React from 'react';
import { ComponentModule } from '../registry';
import { ButtonComponent } from './ButtonComponent';
import { ButtonProperties } from './ButtonProperties';
import { createDefaultButtonProperties } from './types';
import { BUTTON_EVENTS } from '../../events/types';

export const ButtonModule: ComponentModule = {
  type: 'button',
  icon: React.createElement(Square, { size: 20 }),
  label: 'Button',
  category: 'Input',
  sectionedProperties: true,
  contentField: {
    texts: t => ({
      label: t('props.button.sectionLabel', { defaultValue: 'Button label' }),
      placeholder: t('props.button.textPlaceholder', { defaultValue: 'Button text' })
    }),
    binding: true
  },

  render: props => React.createElement(ButtonComponent, props),
  renderProperties: props => React.createElement(ButtonProperties, props),

  availableEvents: BUTTON_EVENTS,

  createNew: () => ({
    id: `button-${Date.now()}`,
    type: 'button',
    content: 'New button',
    properties: createDefaultButtonProperties(),
    minHeight: 48,
    minWidth: 160,
    height: 'auto',
    width: 'fit-content',
    resizable: true
  })
};
