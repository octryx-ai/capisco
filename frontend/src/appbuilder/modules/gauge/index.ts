import { Gauge } from 'lucide-react';
import React from 'react';
import { GaugeComponent } from './GaugeComponent';
import { GaugeProperties } from './GaugeProperties';
import { ComponentModule } from '../registry';

export const GaugeModule: ComponentModule = {
  type: 'gauge',
  icon: React.createElement(Gauge, { size: 20 }),
  label: 'Gauge',
  category: 'Data', sectionedProperties: true,

  render: (props) => React.createElement(GaugeComponent, props),
  renderProperties: (props) => React.createElement(GaugeProperties, props),

  createNew: () => ({
    id: `gauge-${Date.now()}`,
    type: 'gauge',
    content: '',
    properties: {
      label: 'Gauge',
      description: '',
      queryName: '',
      query: '',
      valueField: '',
      // No fixed value or target: a new dial must not show an invented number
      // in the viewer. The editor draws a marked sample until data is bound.
      value: '',
      max: '100',
      maxField: '',
      target: '',
      targetField: '',
      format: 'decimal',
      decimals: '0',
      unit: '',
      thresholds: JSON.stringify(
        [
          { max: 50, status: 'good' },
          { max: 80, status: 'warning' },
          { max: 100, status: 'critical' }
        ],
        null,
        2
      ),
      dataLimit: '1000',
      listenTo: ''
    }
  })
};

export default GaugeModule;
