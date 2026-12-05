import { Cloud } from 'lucide-react';
import React from 'react';
import { WordcloudComponent } from './WordcloudComponent';
import { WordcloudProperties } from './WordcloudProperties';
import { ComponentModule } from '../registry';

export const WordcloudModule: ComponentModule = {
  type: 'wordcloud',
  icon: React.createElement(Cloud, { size: 20 }),
  label: 'Word cloud',
  category: 'Data', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(WordcloudComponent, props),
  renderProperties: (props) => React.createElement(WordcloudProperties, props),

  createNew: () => ({
    id: `wordcloud-${Date.now()}`,
    type: 'wordcloud',
    content: 'Word cloud',
    properties: {
      query: '',
      textField: '',
      weightField: '',
      maxWords: '60',
      dataLimit: '20000'
    }
  })
};
