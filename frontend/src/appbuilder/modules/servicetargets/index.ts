import React from 'react';
import { Timer } from 'lucide-react';
import { ComponentModule, WIDGET_TITLE_FIELD } from '../registry';
import { ServiceTargetsComponent } from './ServiceTargetsComponent';
import { ObjectFieldsProperties } from '../objectfields/ObjectFieldsProperties';

export const ServiceTargetsModule: ComponentModule = {
  type: 'servicetargets',
  icon: React.createElement(Timer, { size: 20 }),
  label: 'Service targets',
  category: 'Data',
  sectionedProperties: true,
  contentField: WIDGET_TITLE_FIELD,
  render: props => React.createElement(ServiceTargetsComponent, props),
  renderProperties: props => React.createElement(ObjectFieldsProperties, props),
  createNew: () => ({
    id: `servicetargets-${Date.now()}`,
    type: 'servicetargets',
    content: 'Service targets',
    properties: { objectType: '', objectId: '${param.id}', workspace: '' }
  })
};
