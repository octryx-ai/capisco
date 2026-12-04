import { ClipboardList } from 'lucide-react';
import React from 'react';
import { FormBuilderComponent } from './FormBuilderComponent';
import { FormBuilderProperties } from './FormBuilderProperties';
import { ComponentModule } from '../registry';

export const FormBuilderModule: ComponentModule = {
  type: 'formbuilder',
  icon: React.createElement(ClipboardList, { size: 20 }),
  label: 'Workflow form',
  category: 'Input',

  render: props => React.createElement(FormBuilderComponent, props),
  renderProperties: props => React.createElement(FormBuilderProperties, props),
  sectionedProperties: true,
  contentField: { texts: t => ({ label: t('props.formbuilder.contentTitle', { defaultValue: 'Fallback title (when the form has no title)' }) }) },

  createNew: () => ({
    id: `formbuilder-${Date.now()}`,
    type: 'formbuilder',
    content: 'Workflow form',
    properties: {
      schema: JSON.stringify({ fields: [] }, null, 2)
    }
  })
};

export * from './types';
export * from './formBuilderSchema';
