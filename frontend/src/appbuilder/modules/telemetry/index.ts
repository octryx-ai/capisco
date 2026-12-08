import React from 'react';
import { ScrollText, Activity, LineChart, Gauge } from 'lucide-react';
import { ComponentModule, WIDGET_TITLE_FIELD } from '../registry';
import { LogViewComponent } from './LogViewComponent';
import { LogViewProperties } from './LogViewProperties';
import { TraceViewComponent } from './TraceViewComponent';
import { TraceViewProperties } from './TraceViewProperties';
import { TimeSeriesComponent } from './TimeSeriesComponent';
import { StatComponent } from './StatComponent';
import { StatProperties, TimeSeriesProperties } from './TimeSeriesProperties';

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
      columns: '',
      traceLink: '',
      traceQueryName: '',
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
      limit: 300,
      initialSearch: '',
      logQueryName: '',
      logLink: '',
      spanActions: ''
    }
  })
};

export const TimeSeriesModule: ComponentModule = {
  type: 'timeseries',
  icon: React.createElement(LineChart, { size: 20 }),
  label: 'Time series',
  category: 'Data',
  sectionedProperties: true,
  contentField: WIDGET_TITLE_FIELD,
  render: props => React.createElement(TimeSeriesComponent, props),
  renderProperties: props => React.createElement(TimeSeriesProperties, props),
  createNew: () => ({
    id: `timeseries-${Date.now()}`,
    type: 'timeseries',
    content: 'Time series',
    properties: {
      queryName: '', timeField: 'time', seriesField: 'series', valueField: 'value', display: 'line', stacked: false,
      unit: 'short', decimals: '', legend: 'list', chartHeight: 220, thresholds: '', defaultRange: '-1h'
    }
  })
};

export const TelemetryStatModule: ComponentModule = {
  type: 'telemetrystat',
  icon: React.createElement(Gauge, { size: 20 }),
  label: 'Telemetry value',
  category: 'Data',
  sectionedProperties: true,
  contentField: WIDGET_TITLE_FIELD,
  render: props => React.createElement(StatComponent, props),
  renderProperties: props => React.createElement(StatProperties, props),
  createNew: () => ({
    id: `telemetrystat-${Date.now()}`,
    type: 'telemetrystat',
    content: 'Value',
    properties: { queryName: '', valueField: 'value', reduce: 'avg', unit: 'short', decimals: '', thresholds: '', caption: '', defaultRange: '-1h' }
  })
};
