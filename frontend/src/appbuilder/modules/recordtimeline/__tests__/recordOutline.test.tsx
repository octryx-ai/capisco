/** Record milestones: the outline look is opt-in; recorded and planned differ in SHAPE (tick disc / dashed ring), not only colour. */
import React from 'react';
import { render } from '@testing-library/react';
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'en' }, t: (k: string, o?: any) => o?.defaultValue || k }) }));
vi.mock('../../../hooks/useRecordSource', () => ({
  useRecordSource: () => ({ row: { created: '2026-07-31T16:24:00Z', due: '2026-08-04T07:00:00Z' }, loading: false, error: null, sample: false, emptyText: '' })
}));
vi.mock('../../RecordFrame', () => ({
  RecordFrame: ({ children, headerActions }: any) => (
    <div>
      {headerActions}
      {children}
    </div>
  )
}));
import { RecordTimelineComponent } from '../RecordTimelineComponent';
import { RecordTimelineModule } from '../index';

const milestones = JSON.stringify([
  { field: 'created', label: 'Alert raised' },
  { field: 'due', label: 'Follow-up', planned: true }
]);

test('outline: tick disc for recorded, dashed ring for planned; without the key the classic look stays', () => {
  expect(RecordTimelineModule.createNew().properties.timelineStyle).toBe('outline');
  const outline = render(
    <RecordTimelineComponent
      component={{ id: 'r', type: 'recordtimeline', properties: { milestones, timelineStyle: 'outline', timeZone: 'Europe/Paris' } } as any}
      editMode={false}
    />
  );
  const list = outline.container.querySelector('ol.apb-milestones--outline')!;
  expect(list).not.toBeNull();
  const [recorded, planned] = [...list.querySelectorAll('.apb-milestone-marker svg')];
  expect(recorded.querySelector('path')).not.toBeNull();
  expect(planned.querySelector('circle')!.getAttribute('stroke-dasharray')).toBeTruthy();
  outline.unmount();
  const classic = render(
    <RecordTimelineComponent component={{ id: 'r', type: 'recordtimeline', properties: { milestones, timeZone: 'Europe/Paris' } } as any} editMode={false} />
  );
  expect(classic.container.querySelector('.apb-milestones--outline')).toBeNull();
  expect(classic.container.querySelector('.apb-milestone-marker svg')).toBeNull();
});
