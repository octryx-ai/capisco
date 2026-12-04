import { Hash } from 'lucide-react';
import React from 'react';
import { BigNumberComponent } from './BigNumberComponent';
import { BigNumberProperties } from './BigNumberProperties';
import { ComponentModule } from '../registry';

export const BigNumberModule: ComponentModule = {
  type: 'bignumber',
  icon: React.createElement(Hash, { size: 20 }),
  label: 'Big number',
  category: 'Data', sectionedProperties: true,

  render: (props) => React.createElement(BigNumberComponent, props),
  renderProperties: (props) => React.createElement(BigNumberProperties, props),

  createNew: () => ({
    id: `bignumber-${Date.now()}`,
    type: 'bignumber',
    content: '',
    properties: {
      label: 'Big number',
      description: '',
      queryName: '',
      query: '',
      valueField: '',
      agg: 'first',
      value: '',
      format: 'compact',
      decimals: '1',
      unit: '',
      compareField: '',
      // A stored property default, not chrome: it is written into the page the
      // author saves and edited there, so it stays a plain English literal
      // rather than a translation that would freeze the creating language.
      compareLabel: 'vs. previous period',
      trendField: '',
      timeField: '',
      showSparkline: 'true',
      invertDelta: 'false',
      dataLimit: '1000',
      listenTo: ''
    }
  })
};

export default BigNumberModule;
