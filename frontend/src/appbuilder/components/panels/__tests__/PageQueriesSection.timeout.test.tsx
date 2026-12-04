import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PageQueriesSection } from '../PageQueriesSection';
import { useAppBuilderStore } from '../../../store';
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_k: string, o?: any) => o?.defaultValue ?? _k, i18n: { language: 'en' } }) }));
// SQL, Cypher and the source kind are edited by administrators only (widget editor)
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ hasRole: (r: string) => r === 'ADMIN' }) }));
afterEach(() => { cleanup(); useAppBuilderStore.getState().resetPageQueries(); });
it('edits an optional timeout and retains it through layout JSON save/reload', () => {
  useAppBuilderStore.getState().setPageQueries([{ name: 'native', datasetId: 7, sql: 'SELECT 1' }]);
  const ui = render(<PageQueriesSection datasets={[]} />);
  fireEvent.click(screen.getByText('native'));
  fireEvent.change(screen.getByLabelText(/Query timeout/), { target: { value: '25000' } });
  const saved = JSON.stringify(Object.values(useAppBuilderStore.getState().pageQueries));
  ui.unmount();
  useAppBuilderStore.getState().resetPageQueries();
  useAppBuilderStore.getState().setPageQueries(JSON.parse(saved));
  render(<PageQueriesSection datasets={[]} />);
  fireEvent.click(screen.getByText('native'));
  expect(screen.getByLabelText(/Query timeout/)).toHaveValue(25000);
  fireEvent.change(screen.getByLabelText(/Query timeout/), { target: { value: '' } });
  expect(useAppBuilderStore.getState().pageQueries.native.timeoutMs).toBeUndefined();
});
