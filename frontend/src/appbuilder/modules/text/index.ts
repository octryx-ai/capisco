import { FileText } from 'lucide-react';
import React from 'react';
import { TextComponent } from './TextComponent';
import { TextProperties } from './TextProperties';
import { ComponentModule } from '../registry';

export const TextModule: ComponentModule = {
  type: 'text',
  icon: React.createElement(FileText, { size: 20 }),
  label: 'Text',
  category: 'Basic',
  sectionedProperties: true,
  contentField: { texts: t => ({ label: t('props.common.text', { defaultValue: 'Text' }), placeholder: '{{row.label}}' }), multiline: true, rows: 3 },

  render: props => React.createElement(TextComponent, props),
  renderProperties: props => React.createElement(TextProperties, props),

  createNew: () => ({
    id: `text-${Date.now()}`,
    type: 'text',
    content: 'New text',
    properties: {}
  })
};
