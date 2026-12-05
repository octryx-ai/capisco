import { Globe2 } from 'lucide-react';
import React from 'react';
import { ChoroplethComponent } from './ChoroplethComponent';
import { ChoroplethProperties } from './ChoroplethProperties';
import type { ComponentModule } from '../registry';

export const ChoroplethModule: ComponentModule = {
  type: 'choropleth',
  icon: React.createElement(Globe2, { size: 20 }),
  label: 'World map by value',
  category: 'Analytics', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(ChoroplethComponent, props),
  renderProperties: (props) => React.createElement(ChoroplethProperties, props),

  createNew: () => ({
    id: `choropleth-${Date.now()}`,
    type: 'choropleth',
    content: 'World map',
    properties: {
      query: '',
      mapLevel: 'countries',
      countryField: '',
      regionField: '',
      regionCountry: '',
      valueField: '',
      agg: 'sum',
      valueFormat: '',
      region: 'world',
      colorSteps: '5',
      pointClick: '',
      exportMenu: 'true',
      dataLimit: '5000'
    }
  })
};
