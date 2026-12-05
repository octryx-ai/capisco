import { Orbit } from 'lucide-react';
import React from 'react';
import { ChordComponent } from './ChordComponent';
import { ChordProperties } from './ChordProperties';
import { ComponentModule } from '../registry';

export const ChordModule: ComponentModule = {
  type: 'chord',
  icon: React.createElement(Orbit, { size: 20 }),
  label: 'Chord',
  category: 'Data', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(ChordComponent, props),
  renderProperties: (props) => React.createElement(ChordProperties, props),

  createNew: () => ({
    id: `chord-${Date.now()}`,
    type: 'chord',
    content: 'Chord',
    properties: {
      query: '',
      sourceField: '',
      targetField: '',
      valueField: '',
      dataLimit: '20000'
    }
  })
};
