import { Gauge } from 'lucide-react';
import React from 'react';
import { ProgressComponent } from './ProgressComponent';
import { ProgressProperties } from './ProgressProperties';
import { ComponentModule, INTERNAL_TITLE_FIELD } from '../registry';

export const ProgressModule: ComponentModule = {
  type: 'progress',
  icon: React.createElement(Gauge, { size: 20 }),
  label: 'Progress',
  category: 'Layout',

  render: (props) => React.createElement(ProgressComponent, props),
  renderProperties: (props) => React.createElement(ProgressProperties, props),
  sectionedProperties: true, contentField: INTERNAL_TITLE_FIELD,

  createNew: () => ({
    id: `progress-${Date.now()}`,
    type: 'progress',
    content: '',
    properties: {
      label: '',
      value: '35',
      max: '100',
      queryName: '',
      valueField: '',
      maxField: '',
      variant: 'bar',
      showPercent: 'true',
      barHeight: '10',
      ringSize: '96',
      ringThickness: '10',
      color: '#2f5ba8',
      trackColor: '#e8e9ec',
      thresholds: JSON.stringify(
        [
          { max: 50, color: '#1c7a52' },
          { max: 80, color: '#a2670f' },
          { max: 100, color: '#c02f2f' }
        ],
        null,
        2
      )
    }
  })
};
