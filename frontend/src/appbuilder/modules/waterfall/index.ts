import { BarChart4 } from 'lucide-react';
import React from 'react';
import { WaterfallComponent } from './WaterfallComponent';
import { WaterfallProperties } from './WaterfallProperties';
import { ComponentModule } from '../registry';

export const WaterfallModule: ComponentModule = {
  type: 'waterfall',
  icon: React.createElement(BarChart4, { size: 20 }),
  label: 'Waterfall',
  category: 'Data', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(WaterfallComponent, props),
  renderProperties: (props) => React.createElement(WaterfallProperties, props),

  createNew: () => ({
    id: `waterfall-${Date.now()}`,
    type: 'waterfall',
    content: 'Waterfall',
    properties: {
      query: '',
      labelField: '',
      valueField: '',
      isTotalField: '',
      dataLimit: '200'
    }
  })
};
