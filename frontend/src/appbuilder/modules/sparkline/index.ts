import { Activity } from 'lucide-react';
import React from 'react';
import { SparklineComponent } from './SparklineComponent';
import { SparklineProperties } from './SparklineProperties';
import { ComponentModule } from '../registry';

export const SparklineModule: ComponentModule = {
  type: 'sparkline',
  icon: React.createElement(Activity, { size: 20 }),
  label: 'Sparkline',
  category: 'Analytics', sectionedProperties: true,

  render: (props) => React.createElement(SparklineComponent, props),
  renderProperties: (props) => React.createElement(SparklineProperties, props),

  createNew: () => ({
    id: `sparkline-${Date.now()}`,
    type: 'sparkline',
    content: 'Sparkline',
    properties: {
      query: '',
      valueField: '',
      xField: '',
      label: '',
      showValue: 'true',
      trendColor: 'false',
      dataLimit: '500'
    }
  })
};
