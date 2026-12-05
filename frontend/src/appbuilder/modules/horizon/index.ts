import { Waves } from 'lucide-react';
import React from 'react';
import { HorizonComponent } from './HorizonComponent';
import { HorizonProperties } from './HorizonProperties';
import type { ComponentModule } from '../registry';

export const HorizonModule: ComponentModule = {
  type: 'horizon',
  icon: React.createElement(Waves, { size: 20 }),
  label: 'Horizon',
  category: 'Analytics', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(HorizonComponent, props),
  renderProperties: (props) => React.createElement(HorizonProperties, props),

  createNew: () => ({
    id: `horizon-${Date.now()}`,
    type: 'horizon',
    content: 'Horizon',
    properties: {
      query: '',
      timeField: '',
      seriesField: '',
      valueFields: '',
      valueFormat: '',
      bands: '3',
      baseline: 'zero',
      scale: 'shared',
      sort: '',
      rowHeight: '28',
      maxSeries: '40',
      pointClick: '',
      exportMenu: 'true',
      dataLimit: '10000'
    }
  })
};
