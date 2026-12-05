import { TableProperties } from 'lucide-react';
import React from 'react';
import { TimeSeriesTableComponent } from './TimeSeriesTableComponent';
import { TimeSeriesTableProperties } from './TimeSeriesTableProperties';
import type { ComponentModule } from '../registry';

export const TimeSeriesTableModule: ComponentModule = {
  type: 'timeseriestable',
  icon: React.createElement(TableProperties, { size: 20 }),
  label: 'Time-series table',
  category: 'Analytics', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(TimeSeriesTableComponent, props),
  renderProperties: (props) => React.createElement(TimeSeriesTableProperties, props),

  createNew: () => ({
    id: `timeseriestable-${Date.now()}`,
    type: 'timeseriestable',
    content: 'Time series',
    properties: {
      query: '',
      entityField: '',
      timeField: '',
      valueFields: '',
      agg: 'sum',
      valueFormat: '',
      compare: '',
      compareField: '',
      changeAs: 'percent',
      colorRule: 'none',
      alertAbove: '',
      maxRows: '50',
      sortBy: 'current',
      sortDir: 'desc',
      pointClick: '',
      exportMenu: 'true',
      dataLimit: '5000'
    }
  })
};
