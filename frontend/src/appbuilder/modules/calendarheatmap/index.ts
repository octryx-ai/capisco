import { CalendarDays } from 'lucide-react';
import React from 'react';
import { CalendarHeatmapComponent } from './CalendarHeatmapComponent';
import { CalendarHeatmapProperties } from './CalendarHeatmapProperties';
import type { ComponentModule } from '../registry';

export const CalendarHeatmapModule: ComponentModule = {
  type: 'calendarheatmap',
  icon: React.createElement(CalendarDays, { size: 20 }),
  label: 'Calendar heatmap',
  category: 'Analytics', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(CalendarHeatmapComponent, props),
  renderProperties: (props) => React.createElement(CalendarHeatmapProperties, props),

  createNew: () => ({
    id: `calendarheatmap-${Date.now()}`,
    type: 'calendarheatmap',
    content: 'Calendar',
    properties: {
      query: '',
      dateField: '',
      valueField: '',
      agg: 'sum',
      valueFormat: '',
      colorSteps: '5',
      pointClick: '',
      exportMenu: 'true',
      dataLimit: '5000'
    }
  })
};
