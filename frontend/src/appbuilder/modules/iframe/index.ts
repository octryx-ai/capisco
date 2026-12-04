import { Frame } from 'lucide-react';
import React from 'react';
import { IframeComponent } from './IframeComponent';
import { IframeProperties } from './IframeProperties';
import { ComponentModule } from '../registry';

export const IframeModule: ComponentModule = {
  type: 'iframe',
  icon: React.createElement(Frame, { size: 20 }),
  label: 'External page',
  category: 'Data',
  contentField: {
    texts: t => ({
      label: t('props.iframe.title', { defaultValue: 'Title (optional, t: key allowed)' }),
      placeholder: t('props.iframe.titlePlaceholder', { defaultValue: 'e.g. order in the other application' })
    })
  },
  render: props => React.createElement(IframeComponent, props),
  renderProperties: props => React.createElement(IframeProperties, props),
  sectionedProperties: true,
  createNew: () => ({
    id: `iframe-${Date.now()}`,
    type: 'iframe',
    content: '',
    properties: {
      url: '',
      mode: 'inline',
      openTarget: 'tab',
      height: '100%',
      sandbox: 'true',
      requireSelection: 'false'
    }
  })
};
