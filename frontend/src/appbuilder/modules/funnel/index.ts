import { Filter } from 'lucide-react';
import React from 'react';
import { FunnelComponent } from './FunnelComponent';
import { FunnelProperties } from './FunnelProperties';
import { ComponentModule } from '../registry';

export const FunnelModule: ComponentModule = {
  type: 'funnel',
  icon: React.createElement(Filter, { size: 20 }),
  label: 'Funnel',
  category: 'Data', sectionedProperties: true,

  render: (props) => React.createElement(FunnelComponent, props),
  renderProperties: (props) => React.createElement(FunnelProperties, props),

  createNew: () => ({
    id: `funnel-${Date.now()}`,
    type: 'funnel',
    content: '',
    properties: {
      label: 'Funnel',
      description: '',
      queryName: '',
      query: '',
      stages: JSON.stringify(
        [
          { label: 'Visited', field: 'visited' },
          { label: 'Reviewed', field: 'reviewed' },
          { label: 'Paid', field: 'paid' }
        ],
        null,
        2
      ),
      labelField: '',
      valueField: '',
      format: 'compact',
      decimals: '1',
      dataLimit: '1000',
      listenTo: ''
    }
  })
};

export default FunnelModule;
