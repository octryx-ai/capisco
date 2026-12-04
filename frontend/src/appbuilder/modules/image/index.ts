import { Image as ImageIcon } from 'lucide-react';
import React from 'react';
import { ImageComponent } from './ImageComponent';
import { ImageProperties } from './ImageProperties';
import { ComponentModule } from '../registry';

export const ImageModule: ComponentModule = {
  type: 'image',
  icon: React.createElement(ImageIcon, { size: 20 }),
  label: 'Image',
  category: 'Data', sectionedProperties: true,

  render: (props) => React.createElement(ImageComponent, props),
  renderProperties: (props) => React.createElement(ImageProperties, props),

  createNew: () => ({
    id: `image-${Date.now()}`,
    type: 'image',
    content: '',
    properties: {
      url: '',
      alt: '',
      fit: 'contain',
      radius: '4px',
      fallbackText: 'Image not available'
    }
  })
};
