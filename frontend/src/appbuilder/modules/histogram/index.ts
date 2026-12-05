import { BarChart4 } from 'lucide-react';
import React from 'react';
import { HistogramComponent } from './HistogramComponent';
import { HistogramProperties } from './HistogramProperties';
import { ComponentModule } from '../registry';

export const HistogramModule: ComponentModule = {
  type: 'histogram',
  icon: React.createElement(BarChart4, { size: 20 }),
  label: 'Distribution (histogram)',
  category: 'Data', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(HistogramComponent, props),
  renderProperties: (props) => React.createElement(HistogramProperties, props),

  createNew: () => ({
    id: `histogram-${Date.now()}`,
    type: 'histogram',
    content: 'Distribution',
    properties: {
      query: '',
      valueField: '',
      bins: '20',
      groupField: '',
      groupMode: 'stacked',
      dataLimit: '20000',
      logScale: 'false',
      showMarkers: 'true'
    }
  })
};
