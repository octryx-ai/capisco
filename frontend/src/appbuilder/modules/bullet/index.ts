import { Target } from 'lucide-react';
import React from 'react';
import { BulletComponent } from './BulletComponent';
import { BulletProperties } from './BulletProperties';
import type { ComponentModule } from '../registry';

export const BulletModule: ComponentModule = {
  type: 'bullet',
  icon: React.createElement(Target, { size: 20 }),
  label: 'Bullet',
  category: 'Analytics', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(BulletComponent, props),
  renderProperties: (props) => React.createElement(BulletProperties, props),

  createNew: () => ({
    id: `bullet-${Date.now()}`,
    type: 'bullet',
    content: 'Actual vs. target',
    properties: {
      query: '',
      labelField: '',
      valueField: '',
      targetField: '',
      rangeFields: '',
      ranges: '',
      maxField: '',
      valueFormat: '',
      direction: 'higherIsBetter',
      sharedScale: 'false',
      maxRows: '20',
      pointClick: '',
      exportMenu: 'true',
      dataLimit: '1000'
    }
  })
};
