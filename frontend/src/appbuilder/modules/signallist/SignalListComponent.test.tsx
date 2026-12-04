import React from 'react';
import { render, fireEvent } from '@testing-library/react';
import { sourceSignals, SignalListComponent } from './SignalListComponent';
const state = vi.hoisted(() => ({
  row: {} as Record<string, unknown>,
  t: (key: string, options: any) => (options?.defaultValue || key).replace('{{count}}', String(options?.count))
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: state.t }) }));
vi.mock('../../hooks/useRecordSource', () => ({ useRecordSource: () => ({ row: state.row, loading: false, error: null, emptyText: 'No record' }) }));
test('source text is preserved and missing entries do not become inferred evidence', () => {
  const config = [{ field: 'raw', source: 'Engine', separator: ' | ', icon: 'alert' }];
  expect(sourceSignals(config, { raw: 'Actual first entry | Actual second entry' }).map(x => x.title)).toEqual(['Actual first entry', 'Actual second entry']);
  expect(sourceSignals(config, { raw: null })).toEqual([]);
  expect(sourceSignals(config, { raw: '<img src=x onerror=alert(1)>' })[0].title).toBe('<img src=x onerror=alert(1)>');
});
test('nine source entries are explicitly expandable without truncation and reset on a new record', () => {
  state.row = { entries: Array.from({ length: 9 }, (_, i) => `Source entry ${i + 1}`) };
  const component = { id: 'entries', type: 'signallist', content: 'Entries', properties: { maxVisible: 4, signals: JSON.stringify([{ field: 'entries' }]) } };
  const r = render(<SignalListComponent component={component} editMode={false} />);
  expect(r.getAllByRole('listitem')).toHaveLength(4);
  fireEvent.click(r.getByRole('button', { name: 'Show all 9 entries' }));
  expect(r.getAllByRole('listitem')).toHaveLength(9);
  expect(r.getByText('Source entry 9')).toBeVisible();
  state.row = { entries: Array.from({ length: 6 }, (_, i) => `Next entry ${i + 1}`) };
  r.rerender(<SignalListComponent component={component} editMode={false} />);
  expect(r.getAllByRole('listitem')).toHaveLength(4);
  expect(r.getByRole('button', { name: 'Show all 6 entries' })).toHaveAttribute('aria-expanded', 'false');
});
test('raw markup remains text instead of executing source HTML', () => {
  state.row = { entries: '<img src=x onerror=alert(1)>' };
  const r = render(
    <SignalListComponent component={{ id: 'entries', type: 'signallist', properties: { signals: '[{"field":"entries"}]' } }} editMode={false} />
  );
  expect(r.getByText('<img src=x onerror=alert(1)>')).toBeVisible();
  expect(r.container.querySelector('img')).toBeNull();
});
test('structured entries retain source/category/details, malformed objects do not show object placeholders', () => {
  const config = [{ field: 'entries' }];
  expect(
    sourceSignals(config, {
      entries: [
        { title: 'Observed', detail: 'Source detail', source: 'Input', category: 'Raw', icon: 'check' },
        { unrecognized: true },
        { detail: 'Detail only' }
      ]
    })
  ).toEqual([
    { title: 'Observed', detail: 'Source detail', source: 'Input', category: 'Raw', icon: 'check' },
    { title: 'Detail only', detail: 'Detail only', source: 'entries', category: '', icon: 'info' }
  ]);
});
