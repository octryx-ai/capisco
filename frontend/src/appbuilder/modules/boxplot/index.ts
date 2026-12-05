import { CandlestickChart } from 'lucide-react';
import React from 'react';
import { BoxplotComponent } from './BoxplotComponent';
import { BoxplotProperties } from './BoxplotProperties';
import { ComponentModule } from '../registry';

export const BoxplotModule: ComponentModule = {
  type: 'boxplot',
  icon: React.createElement(CandlestickChart, { size: 20 }),
  label: 'Boxplot',
  category: 'Data', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(BoxplotComponent, props),
  renderProperties: (props) => React.createElement(BoxplotProperties, props),

  createNew: () => ({
    id: `boxplot-${Date.now()}`,
    type: 'boxplot',
    content: 'Boxplot',
    properties: {
      query: '',
      groupField: '',
      valueField: '',
      dataLimit: '20000'
    }
  })
};
