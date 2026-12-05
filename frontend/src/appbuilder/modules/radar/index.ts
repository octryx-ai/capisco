import { Radar } from 'lucide-react';
import React from 'react';
import { RadarComponent } from './RadarComponent';
import { RadarProperties } from './RadarProperties';
import { ComponentModule } from '../registry';

export const RadarModule: ComponentModule = {
  type: 'radar',
  icon: React.createElement(Radar, { size: 20 }),
  label: 'Radar',
  category: 'Analytics', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(RadarComponent, props),
  renderProperties: (props) => React.createElement(RadarProperties, props),

  createNew: () => ({
    id: `radar-${Date.now()}`,
    type: 'radar',
    content: 'Radar',
    properties: {
      query: '',
      axisField: '',
      valueFields: '',
      seriesField: '',
      dataLimit: '1000'
    }
  })
};
