import { GanttChart } from 'lucide-react';
import React from 'react';
import { GanttComponent } from './GanttComponent';
import { GanttProperties } from './GanttProperties';
import type { ComponentModule } from '../registry';

export const GanttModule: ComponentModule = {
  type: 'gantt',
  icon: React.createElement(GanttChart, { size: 20 }),
  label: 'Gantt',
  category: 'Analytics', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(GanttComponent, props),
  renderProperties: (props) => React.createElement(GanttProperties, props),

  createNew: () => ({
    id: `gantt-${Date.now()}`,
    type: 'gantt',
    content: 'Deadlines',
    properties: {
      query: '',
      labelField: '',
      startField: '',
      endField: '',
      laneField: '',
      colorField: '',
      showToday: 'true',
      maxRows: '200',
      pointClick: '',
      exportMenu: 'true',
      colorScheme: 'stable',
      dataLimit: '2000'
    }
  })
};
