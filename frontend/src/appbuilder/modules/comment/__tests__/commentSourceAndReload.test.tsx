/** Imported entries name their own source, and the history reloads when a form or workflow wrote data. */
import React from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { CommentComponent } from '../CommentComponent';

const state = vi.hoisted(() => ({ rows: [] as any[], calls: 0, t: (k: string, o?: any) => o?.defaultValue ?? k }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: state.t }) }));
vi.mock('../../../utils/registeredQuery', () => ({
  sqlForVars: (q: string) => q,
  datasetFetch: async () => {
    state.calls += 1;
    return { ok: true, json: async () => ({ rows: state.rows }) };
  }
}));
beforeEach(() => {
  state.calls = 0;
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => [] })));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const draw = (extra: Record<string, unknown> = {}) =>
  render(<CommentComponent component={{ id: 'c', type: 'comment', properties: { dataset: '2', query: 'SELECT 1', ...extra } } as any} editMode={false} />);

test('an imported entry shows the source its row names, others the configured label', async () => {
  state.rows = [
    { text: 'Escalated', author: 'admin', source: 'Workflow' },
    { text: 'Imported note', author: 'sync' }
  ];
  draw({ sourceLabel: 'Archive' });
  expect(await screen.findByText('Workflow')).toBeTruthy();
  expect(screen.getByText('Archive')).toBeTruthy();
  expect(screen.queryByText('External system')).toBeNull();
});

test('the history reloads after a form submit reported changed data', async () => {
  state.rows = [{ text: 'First', author: 'a' }];
  draw();
  await screen.findByText('First');
  const before = state.calls;
  state.rows = [{ text: 'First', author: 'a' }, { text: 'Second', author: 'b' }];
  act(() => {
    document.dispatchEvent(new CustomEvent('appbuilder-data-changed', { detail: { source: 'formbuilder' } }));
  });
  await waitFor(() => expect(screen.getByText('Second')).toBeTruthy());
  expect(state.calls).toBeGreaterThan(before);
});
