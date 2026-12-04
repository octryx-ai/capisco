import { Calendar } from 'lucide-react';
import React from 'react';
import { DatePickerComponent } from './DatePickerComponent';
import { DatePickerProperties } from './DatePickerProperties';
import { ComponentModule, INTERNAL_TITLE_FIELD } from '../registry';

export const DatePickerModule: ComponentModule = {
  type: 'datepicker',
  icon: React.createElement(Calendar, { size: 20 }),
  label: 'Date picker',
  category: 'Input',

  render: (props) => React.createElement(DatePickerComponent, props),
  renderProperties: (props) => React.createElement(DatePickerProperties, props),
  sectionedProperties: true, contentField: INTERNAL_TITLE_FIELD,

  createNew: () => ({
    id: `datepicker-${Date.now()}`,
    type: 'datepicker',
    content: '',
    properties: {
      label: 'Date',
      mode: 'date',
      stateName: '',
      defaultValue: '',
      required: false
    }
  })
};
