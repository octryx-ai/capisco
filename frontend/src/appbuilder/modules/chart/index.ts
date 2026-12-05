import { BarChart3 } from 'lucide-react';
import React from 'react';
import { ChartComponent } from './ChartComponent';
import { ChartProperties } from './ChartProperties';
import { ComponentModule } from '../registry';

export const ChartModule: ComponentModule = {
  type: 'chart',
  icon: React.createElement(BarChart3, { size: 20 }),
  label: 'Chart',
  category: 'Data',
  sectionedProperties: true,
  chartNotes: true,

  render: (props) => React.createElement(ChartComponent, props),
  renderProperties: (props) => React.createElement(ChartProperties, props),

  createNew: () => ({
    id: `chart-${Date.now()}`,
    type: 'chart',
    content: 'New chart',
    properties: {
      chartType: 'bar',
      query: '',
      xField: '',
      yFields: ''
    }
  })
};
