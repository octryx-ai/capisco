import { GanttChart } from 'lucide-react';
import React from 'react';
import { StateTimelineComponent } from './StateTimelineComponent';
import { StateTimelineProperties } from './StateTimelineProperties';
import { ComponentModule } from '../registry';

export const StateTimelineModule: ComponentModule = {
  type: 'statetimeline',
  icon: React.createElement(GanttChart, { size: 20 }),
  label: 'Status timeline',
  category: 'Data', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(StateTimelineComponent, props),
  renderProperties: (props) => React.createElement(StateTimelineProperties, props),

  createNew: () => ({
    id: `statetimeline-${Date.now()}`,
    type: 'statetimeline',
    content: 'State timeline',
    properties: {
      query: '',
      entityField: '',
      stateField: '',
      timeField: '',
      maxTracks: '20',
      dataLimit: '20000'
    }
  })
};
