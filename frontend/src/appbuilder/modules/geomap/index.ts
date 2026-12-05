import { MapPin } from 'lucide-react';
import React from 'react';
import { GeomapComponent } from './GeomapComponent';
import { GeomapProperties } from './GeomapProperties';
import { ComponentModule } from '../registry';

export const GeomapModule: ComponentModule = {
  type: 'geomap',
  icon: React.createElement(MapPin, { size: 20 }),
  label: 'Map (geo)',
  category: 'Data', sectionedProperties: true, autoSummary: true,

  render: (props) => React.createElement(GeomapComponent, props),
  renderProperties: (props) => React.createElement(GeomapProperties, props),

  createNew: () => ({
    id: `geomap-${Date.now()}`,
    type: 'geomap',
    content: 'Map',
    properties: {
      query: '',
      mapLayer: 'points',
      basemap: '',
      latField: '',
      lonField: '',
      valueField: '',
      labelField: '',
      colorField: '',
      tileUrl: '',
      height: '',
      dataLimit: '2000',
      pointClick: ''
    }
  })
};
