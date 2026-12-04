import { Paperclip } from 'lucide-react';
import React from 'react';
import { FilePickerComponent } from './FilePickerComponent';
import { FilePickerProperties } from './FilePickerProperties';
import { ComponentModule, INTERNAL_TITLE_FIELD } from '../registry';

export const FilePickerModule: ComponentModule = {
  type: 'filepicker',
  icon: React.createElement(Paperclip, { size: 20 }),
  label: 'File picker',
  category: 'Input',

  render: (props) => React.createElement(FilePickerComponent, props),
  renderProperties: (props) => React.createElement(FilePickerProperties, props),
  sectionedProperties: true, contentField: INTERNAL_TITLE_FIELD,

  createNew: () => ({
    id: `filepicker-${Date.now()}`,
    type: 'filepicker',
    content: '',
    properties: {
      label: 'File',
      stateName: '',
      buttonLabel: '',
      accept: '',
      multiple: false,
      maxFiles: '0',
      maxSizeMb: '0',
      required: false
    }
  })
};
