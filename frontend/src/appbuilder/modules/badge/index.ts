import { Tag } from 'lucide-react';
import React from 'react';
import { BadgeComponent } from './BadgeComponent';
import { BadgeProperties } from './BadgeProperties';
import { ComponentModule } from '../registry';

export const BadgeModule: ComponentModule = {
  type: 'badge',
  icon: React.createElement(Tag, { size: 20 }),
  label: 'Badge',
  category: 'Data', sectionedProperties: true,

  render: (props) => React.createElement(BadgeComponent, props),
  renderProperties: (props) => React.createElement(BadgeProperties, props),

  createNew: () => ({
    id: `badge-${Date.now()}`,
    type: 'badge',
    content: '',
    properties: {
      field: '',
      valueTemplate: '',
      mapping: '{"*":{"text":"Unknown","color":"#656c7a"}}',
      variant: 'soft',
      size: 'md',
      defaultColor: '#656c7a'
    }
  })
};
