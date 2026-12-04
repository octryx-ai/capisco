import { Paperclip } from 'lucide-react';
import React from 'react';
import { DocumentComponent } from './DocumentComponent';
import { DocumentProperties } from './DocumentProperties';
import { ComponentModule } from '../registry';

export const DocumentModule: ComponentModule = {
  type: 'document',
  icon: React.createElement(Paperclip, { size: 20 }),
  label: 'Attachments',
  category: 'Data',

  render: (props) => React.createElement(DocumentComponent, props),
  renderProperties: (props) => React.createElement(DocumentProperties, props),
  sectionedProperties: true,

  createNew: () => ({
    id: `document-${Date.now()}`,
    type: 'document',
    content: 'Attachments',
    properties: {
      entityKey: 'record_id',
      entityValue: '${param.record_id}',
      showUploadButton: 'true',
      deletable: 'true',
      allowedExtensions: '',
      listenTo: 'capiscoSelectedRow'
    }
  })
};
