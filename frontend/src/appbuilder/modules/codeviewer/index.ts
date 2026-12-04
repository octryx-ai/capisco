import { FileCode } from 'lucide-react';
import React from 'react';
import { CodeViewerComponent } from './CodeViewerComponent';
import { CodeViewerProperties } from './CodeViewerProperties';
import { ComponentModule } from '../registry';

export const CodeViewerModule: ComponentModule = {
  type: 'codeviewer',
  icon: React.createElement(FileCode, { size: 20 }),
  label: 'Code viewer',
  category: 'Data', sectionedProperties: true,

  render: (props) => React.createElement(CodeViewerComponent, props),
  renderProperties: (props) => React.createElement(CodeViewerProperties, props),

  createNew: () => ({
    id: `codeviewer-${Date.now()}`,
    type: 'codeviewer',
    content: '',
    properties: {
      field: '',
      code: '',
      language: '',
      showLineNumbers: 'true',
      wrap: 'false',
      fontSize: '12px',
      maxLines: '2000'
    }
  })
};
