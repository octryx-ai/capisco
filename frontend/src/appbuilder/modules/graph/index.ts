import { Share2 } from 'lucide-react';
import React from 'react';
import { GraphComponent } from './GraphComponent';
import { GraphProperties } from './GraphProperties';
import { ComponentModule } from '../registry';

export const GraphModule: ComponentModule = {
  type: 'graph',
  icon: React.createElement(Share2, { size: 20 }),
  label: 'Graph',
  category: 'Data',
  sectionedProperties: true, autoSummary: true,
  contentField: {
    texts: t => ({
      label: t('props.common.title', { defaultValue: 'Title' }),
      placeholder: t('props.graph.titlePlaceholder', { defaultValue: 'e.g. customers and products' })
    })
  },
  render: props => React.createElement(GraphComponent, props),
  renderProperties: props => React.createElement(GraphProperties, props),
  createNew: () => ({
    id: `graph-${Date.now()}`,
    type: 'graph',
    content: 'Graph',
    properties: {
      format: 'edges',
      sourceField: '',
      targetField: '',
      layout: 'cose',
      maxNodes: '300',
      // New tiles start in the sober line style; existing pages without the property stay classic
      graphStyle: 'outline',
      // New tiles get the whole toolbar; existing pages keep what they had (see GraphControls.toolbarMode)
      toolbar: 'on'
    }
  })
};
