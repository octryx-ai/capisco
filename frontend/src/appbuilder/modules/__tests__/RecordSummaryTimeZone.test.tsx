import React from 'react';
import { render, screen } from '@testing-library/react';
import { RecordSummaryComponent } from '../recordsummary/RecordSummaryComponent';

const translations = vi.hoisted(() => ({ t: (key: string, options: any = {}) => options.defaultValue || key, i18n: { resolvedLanguage: 'en-GB' } }));
vi.mock('react-i18next', () => ({ useTranslation: () => translations }));
const source = vi.hoisted(() => ({ row: { created: '2026-07-01T12:30:45Z' as unknown }, loading: false, error: null }));
vi.mock('../../hooks/useRecordSource', () => ({ useRecordSource: () => source }));
const profiles = vi.hoisted(() => ({ formatProfiles: { clock: { format: 'timestamp', timeZone: 'Europe/Paris' } } }));
vi.mock('../../utils/usePagePresentation', () => ({ usePagePresentation: () => profiles }));

test('summary consumes profile zones with component precedence without relabelling naive/legacy values', async () => {
  const component = {
    id: 'summary',
    type: 'recordsummary',
    properties: { fields: JSON.stringify([{ field: 'created', label: 'Created', formatProfileId: 'clock' }]) }
  } as any;
  const view = render(<RecordSummaryComponent component={component} editMode={false} />);
  expect(await screen.findByText('01/07/2026, 14:30:45 Europe/Paris')).toBeTruthy();
  const local = { ...component, properties: { ...component.properties, timeZone: 'UTC' } };
  view.rerender(<RecordSummaryComponent component={local} editMode={false} />);
  expect(await screen.findByText('01/07/2026, 12:30:45 UTC')).toBeTruthy();
  source.row = { created: '2026-03-29 02:30:00' };
  view.rerender(<RecordSummaryComponent component={local} editMode={false} />);
  expect(await screen.findByText('29/03/2026, 02:30:00')).toBeTruthy();
  source.row = { created: Date.UTC(2026, 6, 1, 12, 30, 45) };
  view.rerender(<RecordSummaryComponent component={local} editMode={false} />);
  expect(await screen.findByText('01/07/2026, 12:30:45')).toBeTruthy();
  source.row = { created: '2026-07-01T12:30:45Z' };
  const old = { ...local, properties: { ...local.properties, fields: JSON.stringify([{ field: 'created', label: 'Created', type: 'timestamp' }]) } };
  view.rerender(<RecordSummaryComponent component={old} editMode={false} />);
  expect(await screen.findByText('01 Jul, 12:30')).toBeTruthy();
});
