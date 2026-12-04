import { MessageSquare } from 'lucide-react';
import React from 'react';
import { ModalComponent } from './ModalComponent';
import { ModalProperties } from './ModalProperties';
import { ComponentModule } from '../registry';

export const ModalModule: ComponentModule = {
  type: 'modal',
  icon: React.createElement(MessageSquare, { size: 20 }),
  label: 'Modal',
  category: 'Layout',
  contentField: { texts: t => ({ label: t('props.modal.content', { defaultValue: 'Content (HTML allowed)' }) }), multiline: true, rows: 5, code: true },

  render: props => React.createElement(ModalComponent, props),
  renderProperties: props => React.createElement(ModalProperties, props),
  sectionedProperties: true,

  createNew: () => ({
    id: `modal-${Date.now()}`,
    type: 'modal',
    content: '<p>Dialog content</p>',
    properties: {
      title: 'Dialog',
      openOn: 'appbuilder-open-modal',
      closeOn: 'appbuilder-close-modal',
      closeLabel: 'Close',
      width: '480',
      closeOnOverlay: 'true',
      contentIsHtml: 'true'
    }
  })
};
