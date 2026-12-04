import React from 'react';
import {ListChecks} from 'lucide-react';
import type {ComponentModule} from '../registry';
import {INTERNAL_TITLE_FIELD} from '../registry';
import {ParameterFormComponent} from './ParameterFormComponent';
import {ParameterFormProperties} from './ParameterFormProperties';
export const ParameterFormModule: ComponentModule = {
  type: 'parameterform', icon: React.createElement(ListChecks, {size: 20}), label: 'Parameter form', category: 'Input',
  render: props => React.createElement(ParameterFormComponent, props),
  renderProperties: props => React.createElement(ParameterFormProperties, props),
  sectionedProperties: true, contentField: INTERNAL_TITLE_FIELD,
  createNew: () => ({id: `parameterform-${Date.now()}`, type: 'parameterform', content: '',
    properties: {mode: 'values', stateName: 'jobParams', queryName: '', schema: '[]', schemaField: 'parameterSchema',
      selectionParam: 'jobId', idField: 'jobId', revisionField: 'revision'}})
};
