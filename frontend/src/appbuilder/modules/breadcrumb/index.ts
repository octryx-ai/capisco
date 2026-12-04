import { ChevronRight } from 'lucide-react';
import React from 'react';
import { BreadcrumbComponent } from './BreadcrumbComponent';
import { BreadcrumbProperties } from './BreadcrumbProperties';
import { ComponentModule, INTERNAL_TITLE_FIELD } from '../registry';

export const BreadcrumbModule: ComponentModule = {
  type: 'breadcrumb',
  icon: React.createElement(ChevronRight, { size: 20 }),
  label: 'Breadcrumb',
  category: 'Navigation',

  render: (props) => React.createElement(BreadcrumbComponent, props),
  renderProperties: (props) => React.createElement(BreadcrumbProperties, props),
  sectionedProperties: true, contentField: INTERNAL_TITLE_FIELD,

  createNew: () => ({
    id: `breadcrumb-${Date.now()}`,
    type: 'breadcrumb',
    content: '',
    properties: {
      // Template WITHOUT pageId, so a fresh tile carries no dead links; only the
      // page author knows which page is meant (see the properties dialog).
      items: JSON.stringify(
        [
          { label: 'Start' },
          { label: 'Detail' }
        ],
        null,
        2
      ),
      separator: '/',
      // No fixed colours in the template: once entered they beat the theme and
      // stay put in dark mode. Empty means "take the theme's colour" - anyone
      // who really wants to can still enter one.
      linkColor: '',
      activeColor: '',
      fontSize: '14'
    }
  })
};
