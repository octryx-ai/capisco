import { Clock } from 'lucide-react';
import React from 'react';
import { TimelineComponent } from './TimelineComponent';
import { TimelineProperties } from './TimelineProperties';
import { ComponentModule, WIDGET_TITLE_FIELD } from '../registry';

export const TimelineModule: ComponentModule = {
  type: 'timeline',
  icon: React.createElement(Clock, { size: 20 }),
  label: 'Timeline',
  category: 'Data', sectionedProperties: true, contentField: { ...WIDGET_TITLE_FIELD, binding: true },

  render: (props) => React.createElement(TimelineComponent, props),
  renderProperties: (props) => React.createElement(TimelineProperties, props),

  createNew: () => ({
    id: `timeline-${Date.now()}`,
    type: 'timeline',
    content: '',
    properties: {
      queryName: '',
      query: '',
      timeField: '',
      titleField: '',
      textField: '',
      sortOrder: 'desc',
      // New tiles take the shared timeline look; pages without the key keep the classic list
      timelineStyle: 'outline',
      timeFormat: 'datetime',
      dataLimit: '100',
      defaultColor: '#2f5ba8'
    }
  })
};
