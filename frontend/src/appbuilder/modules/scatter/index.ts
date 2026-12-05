import { ScatterChart } from 'lucide-react';
import React from 'react';
import { ScatterComponent } from './ScatterComponent';
import { ScatterProperties } from './ScatterProperties';
import { ComponentModule } from '../registry';

export const ScatterModule: ComponentModule = {
  type: 'scatter',
  icon: React.createElement(ScatterChart, { size: 20 }),
  label: 'Scatter plot',
  category: 'Data', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(ScatterComponent, props),
  renderProperties: (props) => React.createElement(ScatterProperties, props),

  createNew: () => ({
    id: `scatter-${Date.now()}`,
    type: 'scatter',
    content: 'Scatter plot',
    properties: {
      query: '',
      xField: '',
      yField: '',
      seriesField: '',
      sizeField: '',
      dataLimit: '2000',
      showTrend: 'false'
    }
  })
};
