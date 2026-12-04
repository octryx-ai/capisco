import { SlidersHorizontal } from 'lucide-react';
import React from 'react';
import { FilterBarComponent } from './FilterBarComponent';
import { FilterBarProperties } from './FilterBarProperties';
import { ComponentModule } from '../registry';

export const FilterBarModule: ComponentModule = {
  type: 'filterbar',
  icon: React.createElement(SlidersHorizontal, { size: 20 }),
  label: 'Filter bar',
  category: 'Input',

  render: (props) => React.createElement(FilterBarComponent, props),
  renderProperties: (props) => React.createElement(FilterBarProperties, props),
  sectionedProperties: true,

  createNew: () => ({
    id: `filterbar-${Date.now()}`,
    type: 'filterbar',
    content: '',
    properties: { filters: '[]' }
  })
};
