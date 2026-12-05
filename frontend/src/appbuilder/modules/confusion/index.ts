import { LayoutGrid } from 'lucide-react';
import React from 'react';
import { ConfusionComponent } from './ConfusionComponent';
import { ConfusionProperties } from './ConfusionProperties';
import { ComponentModule } from '../registry';

/** Confusion matrix at a threshold - a statistics widget. */
export const ConfusionModule: ComponentModule = {
  type: 'confusion',
  icon: React.createElement(LayoutGrid, { size: 20 }),
  label: 'Confusion matrix',
  category: 'Data', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(ConfusionComponent, props),
  renderProperties: (props) => React.createElement(ConfusionProperties, props),

  createNew: () => ({
    id: `confusion-${Date.now()}`,
    type: 'confusion',
    content: 'Confusion matrix',
    properties: {
      query: '',
      labelField: '',
      scoreField: '',
      positiveValue: '1',
      threshold: '0.5',
      allowThresholdChange: 'false',
      dataLimit: '20000'
    }
  })
};

export default ConfusionModule;
