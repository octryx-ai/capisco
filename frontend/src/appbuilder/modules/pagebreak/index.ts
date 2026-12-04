import React from 'react';
import { SeparatorHorizontal } from 'lucide-react';
import { ComponentModule, INTERNAL_TITLE_FIELD } from '../registry';
import { PageBreakComponent } from './PageBreakComponent';
import { PageBreakProperties } from './PageBreakProperties';

/**
 * Page break: everything after it starts on a new printed page. On screen a thin
 * line; the report paginator and the print stylesheet act on it.
 */
export const PageBreakModule: ComponentModule = {
  type: 'pagebreak',
  icon: React.createElement(SeparatorHorizontal, { size: 20 }),
  label: 'Page break',
  category: 'Layout',
  sectionedProperties: true,
  contentField: INTERNAL_TITLE_FIELD,
  render: (props) => React.createElement(PageBreakComponent, props),
  renderProperties: (props) => React.createElement(PageBreakProperties, props),
  createNew: () => ({
    id: `pagebreak-${Date.now()}`,
    type: 'pagebreak',
    content: '',
    properties: {}
  })
};
