import { Star } from 'lucide-react';
import React from 'react';
import { IconComponent } from './IconComponent';
import { IconProperties } from './IconProperties';
import { ComponentModule } from '../registry';

export const IconModule: ComponentModule = {
  type: 'icon',
  icon: React.createElement(Star, { size: 20 }),
  label: 'Icon',
  category: 'Data', sectionedProperties: true,

  render: (props) => React.createElement(IconComponent, props),
  renderProperties: (props) => React.createElement(IconProperties, props),

  createNew: () => ({
    id: `icon-${Date.now()}`,
    type: 'icon',
    content: '',
    properties: {
      icon: 'Info',
      size: '24',
      color: 'var(--apb-text, #4a5058)',
      clickEvent: ''
    }
  })
};
