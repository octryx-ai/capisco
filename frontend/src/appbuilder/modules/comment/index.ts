import { MessageSquare } from 'lucide-react';
import React from 'react';
import { CommentComponent } from './CommentComponent';
import { CommentProperties } from './CommentProperties';
import { ComponentModule } from '../registry';

export const CommentModule: ComponentModule = {
  type: 'comment',
  icon: React.createElement(MessageSquare, { size: 20 }),
  label: 'Comments',
  category: 'Data',

  render: (props) => React.createElement(CommentComponent, props),
  renderProperties: (props) => React.createElement(CommentProperties, props),
  sectionedProperties: true,

  createNew: () => ({
    id: `comment-${Date.now()}`,
    type: 'comment',
    content: 'Comments',
    properties: {
      entityKey: 'record_id',
      entityValue: '${param.record_id}',
      deletable: 'true',
      listenTo: 'capiscoSelectedRow'
    }
  })
};
