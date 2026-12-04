import { Type } from 'lucide-react';
import React from 'react';
import { HeadingComponent } from './HeadingComponent';
import { HeadingProperties } from './HeadingProperties';
import { ComponentModule } from '../registry';

export const HeadingModule: ComponentModule = {
  type: 'heading',
  icon: React.createElement(Type, { size: 20 }),
  label: 'Heading',
  category: 'Basic',
  sectionedProperties: true, contentField: { texts: t => ({ label: t('props.common.text', { defaultValue: 'Text' }) }) },
  
  render: (props) => React.createElement(HeadingComponent, props),
  renderProperties: (props) => React.createElement(HeadingProperties, props),
  
  createNew: () => ({
    id: `heading-${Date.now()}`,
    type: 'heading',
    content: 'New heading',
    properties: {
      level: 'h2'
    }
  })
};