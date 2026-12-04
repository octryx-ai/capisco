import { Frame } from 'lucide-react';
import React from 'react';
import { CardComponent } from './CardComponent';
import { CardProperties } from './CardProperties';
import { ComponentModule } from '../registry';

export const CardModule: ComponentModule = {
  type: 'card',
  icon: React.createElement(Frame, { size: 20 }),
  label: 'Card',
  category: 'Layout',
  contentField: {
    texts: t => ({ label: t('props.card.body', { defaultValue: 'Body (content, HTML allowed)' }) }),
    binding: true,
    multiline: true,
    rows: 5,
    code: true
  },

  render: props => React.createElement(CardComponent, props),
  renderProperties: props => React.createElement(CardProperties, props),
  sectionedProperties: true,

  createNew: () => ({
    id: `card-${Date.now()}`,
    type: 'card',
    content: '<p>Card content</p>',
    properties: {
      title: 'Title',
      subtitle: '',
      icon: '',
      iconColor: '#2f5ba8',
      footer: '',
      shadow: 'none',
      borderWidth: '1',
      borderColor: '',
      radius: '',
      background: '',
      padding: '16',
      bodyIsHtml: 'true'
    }
  })
};
