import React from 'react';
import { ListOrdered } from 'lucide-react';
import { ComponentModule, INTERNAL_TITLE_FIELD } from '../registry';
import { TocComponent } from './TocComponent';
import { TocProperties } from './TocProperties';

/**
 * Table of contents: the page's heading components (properties.level 1-3). On
 * screen a list that jumps to the heading; in a report each entry gets its printed page number.
 */
export const TocModule: ComponentModule = {
  type: 'toc',
  icon: React.createElement(ListOrdered, { size: 20 }),
  label: 'Table of contents',
  category: 'Layout',
  sectionedProperties: true,
  contentField: INTERNAL_TITLE_FIELD,
  render: (props) => React.createElement(TocComponent, props),
  renderProperties: (props) => React.createElement(TocProperties, props),
  createNew: () => ({
    id: `toc-${Date.now()}`,
    type: 'toc',
    content: '',
    properties: {
      title: '',
      depth: 2
    }
  })
};
