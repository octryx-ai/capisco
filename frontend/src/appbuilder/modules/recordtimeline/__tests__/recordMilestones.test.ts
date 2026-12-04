import { milestoneTime, recordMilestones } from '../RecordTimelineComponent';
describe('actual record milestones', () => {
  test.each([null, undefined, '', 'not-a-date', 1e20, Infinity])('invalid %s is omitted', v => expect(milestoneTime(v)).toBeNull());
  test('seconds, milliseconds, zero and ISO retain their actual times', () => {
    expect(milestoneTime(1791443520)).toBe(1791443520000);
    expect(milestoneTime(1791443520000)).toBe(1791443520000);
    expect(milestoneTime(0)).toBe(0);
    expect(milestoneTime('2026-10-08T07:12:00Z')).toBe(1791443520000);
  });
  test('missing closure is never fabricated and planned follow-up stays distinct', () => {
    const items = recordMilestones(
      JSON.stringify([
        { field: 'created', label: 'Created' },
        { field: 'closed', label: 'Closed' },
        { field: 'due', label: 'Follow-up', planned: true }
      ]),
      { created: '2026-10-08T07:12:00Z', closed: null, due: '2026-10-11T07:00:00Z' }
    );
    expect(items.map(i => i.field)).toEqual(['created', 'due']);
    expect(items[1].planned).toBe(true);
  });
  test('invalid field config is rejected', () => expect(() => recordMilestones('[{}]', {})).toThrow());
  test('source-zone JDBC wall clock and offset ISO sort by the same actual instant', () => {
    expect(milestoneTime('2026-10-08 09:12:00', 'Europe/Paris')).toBe(1791443520000);
    const items = recordMilestones(
      [
        { field: 'offset', label: 'Offset' },
        { field: 'local', label: 'Local' }
      ],
      { offset: '2026-10-08T09:14:00+02:00', local: '2026-10-08 09:12:00' },
      'Europe/Paris'
    );
    expect(items.map(i => i.field)).toEqual(['local', 'offset']);
  });
});
