import { SlidersHorizontal } from 'lucide-react';
import React from 'react';
import { SliderComponent } from './SliderComponent';
import { SliderProperties } from './SliderProperties';
import { ComponentModule, INTERNAL_TITLE_FIELD } from '../registry';

export const SliderModule: ComponentModule = {
  type: 'slider',
  icon: React.createElement(SlidersHorizontal, { size: 20 }),
  label: 'Slider',
  category: 'Input',

  render: (props) => React.createElement(SliderComponent, props),
  renderProperties: (props) => React.createElement(SliderProperties, props),
  sectionedProperties: true, contentField: INTERNAL_TITLE_FIELD,

  createNew: () => ({
    id: `slider-${Date.now()}`,
    type: 'slider',
    content: '',
    properties: {
      label: 'Slider',
      stateName: '',
      min: '0',
      max: '100',
      step: '1',
      defaultValue: '0',
      showValue: true,
      required: false
    }
  })
};
