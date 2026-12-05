import { Milestone } from 'lucide-react';
import React from 'react';
import { EventTimelineComponent } from './EventTimelineComponent';
import { EventTimelineProperties } from './EventTimelineProperties';
import { ComponentModule } from '../registry';
import { RECOMMENDED_STYLE } from './styleModel';

/**
 * Horizontal event timeline on a local time axis in four styles (lanes,
 * track, cards, classic pins), colour/shape by status, markers, zoom/pan,
 * own date range, bundles when dense.
 * (The vertical list "timeline" stays as it is.)
 */
export const EventTimelineModule: ComponentModule = {
  type: 'eventtimeline',
  icon: React.createElement(Milestone, { size: 20 }),
  label: 'Event timeline',
  category: 'Data',
  sectionedProperties: true,
  chartNotes: true,

  render: props => React.createElement(EventTimelineComponent, props),
  renderProperties: props => React.createElement(EventTimelineProperties, props),

  createNew: () => ({
    id: `eventtimeline-${Date.now()}`,
    type: 'eventtimeline',
    content: 'Timeline',
    properties: {
      // New tiles start with the recommended drawing; a page without the key keeps the classic one
      timelineStyle: RECOMMENDED_STYLE,
      queryName: '',
      timeField: 'event_time',
      labelField: 'amount',
      labelFormat: 'currency',
      currencyField: 'currency',
      colorField: 'status',
      colors: '',
      markers: '',
      timeZone: '',
      maxLabelRows: '6',
      zoom: 'true',
      showRangeControl: 'true',
      clickAction: 'select'
    }
  })
};
