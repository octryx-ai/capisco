import { ShieldCheck } from 'lucide-react';
import React from 'react';
import { ApprovalPanelComponent } from './ApprovalPanelComponent';
import { ComponentModule } from '../registry';
import { ApprovalPanelProperties } from './ApprovalPanelProperties';

export const ApprovalPanelModule: ComponentModule = {
  type: 'approvalpanel',
  icon: React.createElement(ShieldCheck, { size: 20 }),
  label: 'Approvals',
  category: 'Data',
  contentField: {
    texts: t => ({
      label: t('props.approvalpanel.title', { defaultValue: 'Title' }),
      placeholder: t('props.approvalpanel.titlePlaceholder', { defaultValue: 'Open approvals' })
    })
  },

  render: props => React.createElement(ApprovalPanelComponent, props),
  renderProperties: props => React.createElement(ApprovalPanelProperties, props),
  sectionedProperties: true,

  createNew: () => ({
    id: `approvalpanel-${Date.now()}`,
    type: 'approvalpanel',
    content: 'Open approvals',
    properties: {
      refreshSeconds: 60,
      maxItems: 10
    }
  })
};
