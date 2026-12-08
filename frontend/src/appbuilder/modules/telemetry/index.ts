import React from 'react';
import { ScrollText, Activity } from 'lucide-react';
import { ComponentModule, WIDGET_TITLE_FIELD } from '../registry';
import { LogViewComponent } from './LogViewComponent';
import { LogViewProperties } from './LogViewProperties';
import { TraceViewComponent } from './TraceViewComponent';
import { TraceViewProperties } from './TraceViewProperties';

export const LogViewModule: ComponentModule = {
  type: 'logview',
  icon: React.createElement(ScrollText, { size: 20 }),
  label: 'Log view',
  category: 'Data',
  sectionedProperties: true,
  contentField: WIDGET_TITLE_FIELD,
  render: props => React.createElement(LogViewComponent, props),
  renderProperties: props => React.createElement(LogViewProperties, props),
  createNew: () => ({
    id: `logview-${Date.now()}`,
    type: 'logview',
    content: 'Logs',
    properties: {
      queryName: '',
      facetFields: 'severity,service,host',
      defaultRange: '-1h',
      limit: 300,
      liveSeconds: 5,
      initialSearch: '',
      initialFilters: '',
      traceId: '',
      traceLink: '',
      lineActions: ''
    }
  })
};

export const TraceViewModule: ComponentModule = {
  type: 'traceview',
  icon: React.createElement(Activity, { size: 20 }),
  label: 'Trace view',
  category: 'Data',
  sectionedProperties: true,
  contentField: WIDGET_TITLE_FIELD,
  render: props => React.createElement(TraceViewComponent, props),
  renderProperties: props => React.createElement(TraceViewProperties, props),
  createNew: () => ({
    id: `traceview-${Date.now()}`,
    type: 'traceview',
    content: 'Traces',
    properties: {
      queryName: '',
      traceId: '',
      defaultRange: '-1h',
      limit: 100,
      logLink: '',
      spanActions: ''
    }
  })
};
