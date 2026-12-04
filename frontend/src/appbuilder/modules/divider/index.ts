import { SeparatorHorizontal } from 'lucide-react';
import React from 'react';
import { DividerComponent } from './DividerComponent';
import { DividerProperties } from './DividerProperties';
import { ComponentModule } from '../registry';

export const DividerModule: ComponentModule = {
  type: 'divider',
  icon: React.createElement(SeparatorHorizontal, { size: 20 }),
  label: 'Divider',
  category: 'Layout',

  render: props => React.createElement(DividerComponent, props),
  renderProperties: props => React.createElement(DividerProperties, props),
  sectionedProperties: true,
  contentField: { texts: t => ({ label: t('props.divider.contentFallback', { defaultValue: 'Fallback text (when the text above is empty)' }) }) },

  createNew: () => ({
    id: `divider-${Date.now()}`,
    type: 'divider',
    content: '',
    properties: {
      text: '',
      align: 'center',
      thickness: '1',
      color: '#e8e9ec',
      lineStyle: 'solid',
      textColor: '#656c7a',
      marginY: '12'
    }
  })
};
