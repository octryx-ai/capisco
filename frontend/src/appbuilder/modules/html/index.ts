import { Code } from 'lucide-react';
import React from 'react';
import { HtmlComponent } from './HtmlComponent';
import { HtmlProperties } from './HtmlProperties';
import { ComponentModule } from '../registry';

export const HtmlModule: ComponentModule = {
  type: 'html',
  icon: React.createElement(Code, { size: 20 }),
  label: 'HTML',
  category: 'Basic',
  sectionedProperties: true,

  render: (props) => React.createElement(HtmlComponent, props),
  renderProperties: (props) => React.createElement(HtmlProperties, props),

  // content = tile title (empty), properties.html = the content - see HtmlComponent
  createNew: () => ({
    id: `html-${Date.now()}`,
    type: 'html',
    content: '',
    properties: { html: '<p>New HTML content</p>' }
  })
};
