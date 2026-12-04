import { Braces } from 'lucide-react';
import React from 'react';
import { JsonViewerComponent } from './JsonViewerComponent';
import { JsonViewerProperties } from './JsonViewerProperties';
import { ComponentModule, WIDGET_TITLE_FIELD } from '../registry';

export const JsonViewerModule: ComponentModule = {
  type: 'jsonviewer',
  icon: React.createElement(Braces, { size: 20 }),
  label: 'JSON viewer',
  category: 'Data', sectionedProperties: true, contentField: WIDGET_TITLE_FIELD,

  render: (props) => React.createElement(JsonViewerComponent, props),
  renderProperties: (props) => React.createElement(JsonViewerProperties, props),

  createNew: () => ({
    id: `jsonviewer-${Date.now()}`,
    type: 'jsonviewer',
    content: '',
    properties: {
      source: 'selection',
      field: '',
      initialDepth: '1',
      maxDepth: '6',
      dataLimit: '100',
      rootLabel: 'root'
    }
  })
};
