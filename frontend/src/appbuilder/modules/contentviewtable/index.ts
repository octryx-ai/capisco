import { TableProperties } from 'lucide-react';
import React from 'react';
import { ContentViewTableComponent } from './ContentViewTableComponent';
import { ContentViewTableProperties } from './properties';
import { ComponentModule, INTERNAL_TITLE_FIELD } from '../registry';

export const ContentViewTableModule: ComponentModule = {
  type: 'contentviewtable',
  icon: React.createElement(TableProperties, { size: 20 }),
  label: 'Content View Table',
  category: 'Data',
  sectionedProperties: true, contentField: INTERNAL_TITLE_FIELD,
  
  render: (props) => React.createElement(ContentViewTableComponent, props),
  renderProperties: (props) => React.createElement(ContentViewTableProperties, props),
  
  createNew: () => ({
    id: `contentviewtable-${Date.now()}`,
    type: 'contentviewtable',
    content: 'Content View Table',
    properties: {
      rows: JSON.stringify([
        {
          id: `row-${Date.now()}`,
          label: 'Key',
          variables: [{
            id: `var-${Date.now()}`,
            name: 'id_key',
            valueType: 'text'
          }],
          formatting: {}
        }
      ]),
      style: JSON.stringify({
        headerBackgroundColor: '#f9fafb',
        headerTextColor: '#4a5058',
        rowBackgroundColor: '#ffffff',
        rowAlternateBackgroundColor: '#f3f4f6',
        borderColor: '#e8e9ec',
        width: '100%',
        maxHeight: '400px',
        fontSize: '14px',
        labelFontSize: '14px',
        valueFontSize: '14px'
      }),
      listenTo: 'capiscoSelectedRow'
    }
  })
};
