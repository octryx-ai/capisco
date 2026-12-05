import { Activity } from 'lucide-react';
import React from 'react';
import { RocComponent } from './RocComponent';
import { RocProperties } from './RocProperties';
import { ComponentModule } from '../registry';

/** ROC curve with AUC - a statistics widget for score quality. */
export const RocModule: ComponentModule = {
  type: 'roc',
  icon: React.createElement(Activity, { size: 20 }),
  label: 'ROC curve',
  category: 'Data', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(RocComponent, props),
  renderProperties: (props) => React.createElement(RocProperties, props),

  createNew: () => ({
    id: `roc-${Date.now()}`,
    type: 'roc',
    content: 'ROC curve',
    properties: {
      query: '',
      labelField: '',
      scoreField: '',
      positiveValue: '1',
      maxPoints: '200',
      dataLimit: '20000'
    }
  })
};

export default RocModule;
