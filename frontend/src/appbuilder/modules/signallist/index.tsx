import { ListChecks } from 'lucide-react';
import { ComponentModule, WIDGET_TITLE_FIELD } from '../registry';
import { SignalListProperties } from './SignalListProperties';
import { SignalListComponent } from './SignalListComponent';
export const SignalListModule: ComponentModule = {
  type: 'signallist',
  label: 'Indicator list',
  icon: <ListChecks size={20} />,
  category: 'Data',
  sectionedProperties: true,
  contentField: WIDGET_TITLE_FIELD,
  render: p => <SignalListComponent {...p} />,
  renderProperties: p => <SignalListProperties {...p} />,
  createNew: () => ({
    id: `signallist-${Date.now()}`,
    type: 'signallist',
    content: 'Indicators',
    properties: {
      queryName: '',
      listenTo: 'capiscoSelectedRow',
      tone: 'neutral',
      signals: JSON.stringify([{ field: 'indicators', icon: 'info', source: 'Source' }])
    }
  })
};
