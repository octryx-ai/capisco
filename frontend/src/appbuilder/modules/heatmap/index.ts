import { LayoutGrid } from 'lucide-react';
import React from 'react';
import { HeatmapComponent } from './HeatmapComponent';
import { HeatmapProperties } from './HeatmapProperties';
import { ComponentModule } from '../registry';

export const HeatmapModule: ComponentModule = {
  type: 'heatmap',
  icon: React.createElement(LayoutGrid, { size: 20 }),
  label: 'Grid (heatmap)',
  category: 'Data', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(HeatmapComponent, props),
  renderProperties: (props) => React.createElement(HeatmapProperties, props),

  createNew: () => ({
    id: `heatmap-${Date.now()}`,
    type: 'heatmap',
    content: 'Grid',
    properties: {
      query: '',
      xField: '',
      yField: '',
      valueField: '',
      agg: 'sum',
      maxCells: '2500',
      diverging: 'false'
    }
  })
};
