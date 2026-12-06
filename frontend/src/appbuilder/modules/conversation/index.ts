import React from 'react';
import { MessagesSquare } from 'lucide-react';
import { ComponentModule, WIDGET_TITLE_FIELD } from '../registry';
import { ConversationComponent } from './ConversationComponent';
import { ConversationProperties } from './ConversationProperties';
import { ENTRY_ACTIONS } from './composerDraft';
import { DEFAULT_WORKFLOW_INPUT } from './composerWorkflowInput';
import { DEFAULT_FIELDS } from './conversationModel';

export const ConversationModule: ComponentModule = {
  type: 'conversation',
  icon: React.createElement(MessagesSquare, { size: 20 }),
  label: 'Conversation',
  category: 'Data',
  sectionedProperties: true,
  contentField: WIDGET_TITLE_FIELD,
  templateProperties: ['workflowInput'],

  render: props => React.createElement(ConversationComponent, props),
  renderProperties: props => React.createElement(ConversationProperties, props),

  createNew: () => ({
    id: `conversation-${Date.now()}`,
    type: 'conversation',
    content: 'Conversation',
    properties: {
      queryName: '',
      ...DEFAULT_FIELDS,
      bodyFormat: 'text',
      sortOrder: 'asc',
      entryActions: ENTRY_ACTIONS.join(','),
      newMessage: true,
      workflowId: '',
      workflowInput: DEFAULT_WORKFLOW_INPUT,
      refreshQueries: true,
      hideInternalForRoles: ''
    }
  })
};
