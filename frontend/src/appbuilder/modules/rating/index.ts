import { Star } from 'lucide-react';
import React from 'react';
import { RatingComponent } from './RatingComponent';
import { RatingProperties } from './RatingProperties';
import { ComponentModule, INTERNAL_TITLE_FIELD } from '../registry';

export const RatingModule: ComponentModule = {
  type: 'rating',
  icon: React.createElement(Star, { size: 20 }),
  label: 'Rating',
  category: 'Input',

  render: (props) => React.createElement(RatingComponent, props),
  renderProperties: (props) => React.createElement(RatingProperties, props),
  sectionedProperties: true, contentField: INTERNAL_TITLE_FIELD,

  createNew: () => ({
    id: `rating-${Date.now()}`,
    type: 'rating',
    content: '',
    properties: {
      label: 'Rating',
      stateName: '',
      maxRating: '5',
      starSize: '22',
      color: '#a2670f',
      defaultValue: '0',
      required: false
    }
  })
};
