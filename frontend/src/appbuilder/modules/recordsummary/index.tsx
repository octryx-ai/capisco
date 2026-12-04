import { Layout } from 'lucide-react';
import { ComponentModule, WIDGET_TITLE_FIELD } from '../registry';
import { RecordSummaryProperties } from './RecordSummaryProperties';
import { RecordSummaryComponent } from './RecordSummaryComponent';
export const RecordSummaryModule: ComponentModule = {
  type: 'recordsummary',
  label: 'Record summary',
  icon: <Layout size={20} />,
  category: 'Data',
  sectionedProperties: true,
  contentField: WIDGET_TITLE_FIELD,
  render: p => <RecordSummaryComponent {...p} />,
  renderProperties: p => <RecordSummaryProperties {...p} />,
  createNew: () => ({
    id: `recordsummary-${Date.now()}`,
    type: 'recordsummary',
    content: 'Selected record',
    properties: {
      queryName: '',
      listenTo: 'capiscoSelectedRow',
      variant: 'grid',
      fields: JSON.stringify([
        { field: 'id', label: 'Record' },
        { field: 'amount', label: 'Amount', type: 'number', emphasis: true },
        { field: 'progress_pct', label: 'Progress %', type: 'number', scaleMax: 100 }
      ])
    }
  })
};
