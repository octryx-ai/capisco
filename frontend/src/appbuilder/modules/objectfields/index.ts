import React from 'react';
import { ListChecks } from 'lucide-react';
import { ComponentModule, WIDGET_TITLE_FIELD } from '../registry';
import { ObjectFieldsComponent } from './ObjectFieldsComponent';
import { ObjectFieldsProperties } from './ObjectFieldsProperties';

export const ObjectFieldsModule: ComponentModule = {
  type: 'objectfields',
  icon: React.createElement(ListChecks, { size: 20 }),
  label: 'Object fields',
  category: 'Data',
  sectionedProperties: true,
  contentField: WIDGET_TITLE_FIELD,
  render: props => React.createElement(ObjectFieldsComponent, props),
  renderProperties: props => React.createElement(ObjectFieldsProperties, props),
  createNew: () => ({
    id: `objectfields-${Date.now()}`,
    type: 'objectfields',
    content: 'Fields',
    properties: { objectType: '', objectId: '${param.id}', workspace: '' }
  })
};
