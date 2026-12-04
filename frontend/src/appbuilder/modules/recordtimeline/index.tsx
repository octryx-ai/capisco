import { Clock } from 'lucide-react';
import { ComponentModule, WIDGET_TITLE_FIELD } from '../registry';
import { RecordTimelineProperties } from './RecordTimelineProperties';
import { RecordTimelineComponent } from './RecordTimelineComponent';
export const RecordTimelineModule: ComponentModule = {
  type: 'recordtimeline',
  label: 'Record milestones',
  icon: <Clock size={20} />,
  category: 'Data',
  sectionedProperties: true,
  contentField: WIDGET_TITLE_FIELD,
  render: p => <RecordTimelineComponent {...p} />,
  renderProperties: p => <RecordTimelineProperties {...p} />,
  createNew: () => ({
    id: `recordtimeline-${Date.now()}`,
    type: 'recordtimeline',
    content: 'Milestones',
    properties: {
      timelineStyle: 'outline',
      queryName: '',
      listenTo: 'capiscoSelectedRow',
      milestones: JSON.stringify([
        { field: 'created', label: 'Created' },
        { field: 'updated', label: 'Last edited' },
        { field: 'due', label: 'Follow-up', planned: true }
      ])
    }
  })
};
