import { ChevronDownSquare } from 'lucide-react';
import React from 'react';
import { AccordionComponent } from './AccordionComponent';
import { AccordionProperties } from './AccordionProperties';
import { ComponentModule, INTERNAL_TITLE_FIELD } from '../registry';

export const AccordionModule: ComponentModule = {
  type: 'accordion',
  icon: React.createElement(ChevronDownSquare, { size: 20 }),
  label: 'Accordion',
  category: 'Layout',

  render: (props) => React.createElement(AccordionComponent, props),
  renderProperties: (props) => React.createElement(AccordionProperties, props),
  sectionedProperties: true, contentField: INTERNAL_TITLE_FIELD,

  createNew: () => ({
    id: `accordion-${Date.now()}`,
    type: 'accordion',
    content: '',
    properties: {
      sections: JSON.stringify(
        [
          { id: 'sec1', title: 'Section 1', content: '<p>Content 1</p>' },
          { id: 'sec2', title: 'Section 2', content: '<p>Content 2</p>' }
        ],
        null,
        2
      ),
      allowMultiple: 'true',
      defaultOpen: '',
      contentIsHtml: 'true'
    }
  })
};
