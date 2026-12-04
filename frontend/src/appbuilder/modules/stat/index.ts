import { TrendingUp } from 'lucide-react';
import React from 'react';
import { StatComponent } from './StatComponent';
import { StatProperties } from './StatProperties';
import { ComponentModule, INTERNAL_TITLE_FIELD } from '../registry';

export const StatModule: ComponentModule = {
  type: 'stat',
  icon: React.createElement(TrendingUp, { size: 20 }),
  label: 'KPI tile',
  category: 'Layout',
  sectionedProperties: true, contentField: INTERNAL_TITLE_FIELD,

  render: (props) => React.createElement(StatComponent, props),
  renderProperties: (props) => React.createElement(StatProperties, props),

  createNew: () => ({
    id: `stat-${Date.now()}`,
    type: 'stat',
    content: '',
    properties: {
      label: 'Big number',
      value: '0',
      unit: '',
      queryName: '',
      valueField: '',
      trend: '',
      trendField: '',
      trendSuffix: '%',
      invertTrendColor: 'false',
      icon: '',
      iconColor: '',
      valueColor: '',
      align: 'left',
      decimals: '',
      format: '',
      clickEvent: 'appbuilder-stat-click',
      clickAction: ''
    }
  })
};
