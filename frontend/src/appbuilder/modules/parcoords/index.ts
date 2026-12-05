import { AlignHorizontalDistributeCenter } from 'lucide-react';
import React from 'react';
import { ParcoordsComponent } from './ParcoordsComponent';
import { ParcoordsProperties } from './ParcoordsProperties';
import { ComponentModule } from '../registry';

export const ParcoordsModule: ComponentModule = {
  type: 'parcoords',
  icon: React.createElement(AlignHorizontalDistributeCenter, { size: 20 }),
  label: 'Parallel coordinates',
  category: 'Data', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(ParcoordsComponent, props),
  renderProperties: (props) => React.createElement(ParcoordsProperties, props),

  createNew: () => ({
    id: `parcoords-${Date.now()}`,
    type: 'parcoords',
    content: 'Parallel coordinates',
    properties: {
      query: '',
      valueFields: '',
      dataLimit: '1000'
    }
  })
};
